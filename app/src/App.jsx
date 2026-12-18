import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Box, Circle, Cone, Cylinder, Download, Layers, Move, Rotate3D, Scaling, Settings2, Sphere, Trash2, X, PlugZap, RefreshCw, ShieldCheck } from 'lucide-react';

const primitiveTypes = {
  Cube: () => new THREE.BoxGeometry(1, 1, 1),
  Sphere: () => new THREE.SphereGeometry(0.65, 32, 24),
  Cylinder: () => new THREE.CylinderGeometry(0.55, 0.55, 1, 32),
  Cone: () => new THREE.ConeGeometry(0.65, 1.2, 32),
  Torus: () => new THREE.TorusGeometry(0.55, 0.2, 16, 48)
};

async function readMcpResponse(response) {
  const body = await response.text();
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${body.slice(0, 220) || response.statusText}`);
  if (!body.trim()) return null;
  if (body.includes('event:') || body.includes('data:')) {
    const data = body.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).filter(Boolean);
    const payload = data.find(line => line !== '[DONE]');
    return payload ? JSON.parse(payload) : null;
  }
  return JSON.parse(body);
}

export default function App() {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const objectsRef = useRef([]);
  const selectedRef = useRef(null);
  const [objects, setObjects] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [tool, setTool] = useState('move');
  const [panel, setPanel] = useState('create');
  const [status, setStatus] = useState('Ready');
  const [showMcp, setShowMcp] = useState(false);
  const [mcpUrl, setMcpUrl] = useState('https://web.rustudio.org/__mcp/9004484a333cc8ef');
  const [mcpReference, setMcpReference] = useState('47ffe5e900136693068759d5354a8a74');
  const [bearer, setBearer] = useState('');
  const [mcpState, setMcpState] = useState('disconnected');
  const [mcpMessage, setMcpMessage] = useState('Enter your bearer token to connect.');
  const [mcpTools, setMcpTools] = useState([]);
  const [connecting, setConnecting] = useState(false);
  const mcpSessionRef = useRef(null);

  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#171a22');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(48, host.clientWidth / host.clientHeight, 0.1, 100);
    camera.position.set(4, 3.2, 5);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x34394a, 2));
    const key = new THREE.DirectionalLight(0xffffff, 2.5);
    key.position.set(4, 7, 5);
    key.castShadow = true;
    scene.add(key);

    const grid = new THREE.GridHelper(20, 20, 0x596174, 0x303644);
    grid.position.y = -0.75;
    scene.add(grid);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.18 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.76;
    floor.receiveShadow = true;
    scene.add(floor);

    let dragging = false;
    let previous = { x: 0, y: 0 };
    const onPointerDown = (event) => {
      dragging = true;
      previous = { x: event.clientX, y: event.clientY };
      renderer.domElement.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = (event) => {
      if (!dragging) return;
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;
      previous = { x: event.clientX, y: event.clientY };
      camera.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), -dx * 0.006);
      camera.position.y = THREE.MathUtils.clamp(camera.position.y + dy * 0.012, 0.5, 9);
      camera.lookAt(0, 0, 0);
    };
    const onPointerUp = () => { dragging = false; };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    let frame;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.dispose();
      host.removeChild(renderer.domElement);
    };
  }, []);

  const addObject = (type) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const geometry = primitiveTypes[type]();
    const material = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(Math.random() * 0.12 + 0.52, 0.48, 0.58), roughness: 0.55, metalness: 0.08 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set((objectsRef.current.length % 3) * 1.3 - 1.3, 0, 0);
    mesh.castShadow = true;
    mesh.userData.label = type;
    const id = crypto.randomUUID();
    mesh.userData.id = id;
    scene.add(mesh);
    const next = [...objectsRef.current, { id, name: type, mesh }];
    objectsRef.current = next;
    setObjects(next.map(({ id, name }) => ({ id, name })));
    selectObject(id);
    setStatus(type + ' added');
  };

  const selectObject = (id) => {
    selectedRef.current = id;
    setSelectedId(id);
    objectsRef.current.forEach(({ id: itemId, mesh }) => {
      mesh.material.emissive.set(itemId === id ? '#263c55' : '#000000');
    });
  };

  const deleteSelected = () => {
    const selected = objectsRef.current.find((item) => item.id === selectedId);
    if (!selected) return;
    sceneRef.current.remove(selected.mesh);
    selected.mesh.geometry.dispose();
    selected.mesh.material.dispose();
    const next = objectsRef.current.filter((item) => item.id !== selectedId);
    objectsRef.current = next;
    setObjects(next.map(({ id, name }) => ({ id, name })));
    setSelectedId(null);
    setStatus('Object deleted');
  };

  const exportScene = () => {
    const payload = {
      format: 'blender-mobile-scene-v1',
      objects: objectsRef.current.map(({ id, name, mesh }) => ({
        id, name,
        position: mesh.position.toArray(),
        rotation: [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z],
        scale: mesh.scale.toArray(),
        color: '#' + mesh.material.color.getHexString()
      }))
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'my-scene.bmscene.json';
    anchor.click();
    URL.revokeObjectURL(url);
    setStatus('Scene exported');
  };

  const connectRustudio = async () => {
    if (!mcpUrl.trim() || !bearer.trim()) {
      setMcpState('error');
      setMcpMessage('MCP endpoint and bearer token are both required.');
      return;
    }
    setConnecting(true);
    setMcpState('connecting');
    setMcpMessage('Starting MCP handshake…');
    setMcpTools([]);
    mcpSessionRef.current = null;
    const endpoint = mcpUrl.trim();
    const headers = {
      'Authorization': 'Bearer ' + bearer.trim(),
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream'
    };
    const post = async (payload, protocolVersion) => {
      const requestHeaders = { ...headers };
      if (mcpSessionRef.current) requestHeaders['Mcp-Session-Id'] = mcpSessionRef.current;
      if (protocolVersion) requestHeaders['MCP-Protocol-Version'] = protocolVersion;
      const response = await fetch(endpoint, { method: 'POST', headers: requestHeaders, body: JSON.stringify(payload) });
      const session = response.headers.get('Mcp-Session-Id');
      if (session) mcpSessionRef.current = session;
      return readMcpResponse(response);
    };
    try {
      const initialized = await post({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'Blender Mobile', version: '0.1.1' }
        }
      });
      if (initialized?.error) throw new Error(initialized.error.message || 'MCP initialization failed.');
      const protocol = initialized?.result?.protocolVersion || '2025-03-26';
      await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, protocol);
      const listed = await post({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, protocol);
      if (listed?.error) throw new Error(listed.error.message || 'Could not retrieve MCP tools.');
      const available = listed?.result?.tools || [];
      setMcpTools(available.map(item => ({ name: item.name, description: item.description || '' })));
      setMcpState('connected');
      setMcpMessage(`Connected. ${available.length} tools discovered from Rustudio.`);
      setStatus('Rustudio MCP connected');
    } catch (error) {
      setMcpState('error');
      setMcpMessage(error?.message || 'Connection failed. Check the endpoint, token, and server CORS settings.');
      mcpSessionRef.current = null;
    } finally {
      setConnecting(false);
    }
  };

  const disconnectRustudio = () => {
    setBearer('');
    setMcpTools([]);
    setMcpState('disconnected');
    setMcpMessage('Disconnected. The bearer token was cleared from this session.');
    mcpSessionRef.current = null;
  };

  const selected = objectsRef.current.find((item) => item.id === selectedId);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark">B<span>·</span></div>
        <div className="brand-copy"><strong>BLENDER MOBILE</strong><small>3D WORKSPACE · PREVIEW</small></div>
        <button className={mcpState === 'connected' ? 'icon-button mcp-connected' : 'icon-button'} onClick={() => setShowMcp(true)} aria-label="Rustudio MCP connection"><PlugZap size={19}/></button>
        <button className="icon-button" onClick={exportScene} aria-label="Export scene"><Download size={19} /></button>
      </header>

      <section className="viewport-wrap">
        <div className="viewport" ref={mountRef} />
        <div className="viewport-label"><span className="live-dot" /> PERSPECTIVE <span>·</span> 3D VIEW</div>
        <div className="viewport-hint">Drag to orbit · Add an object to begin</div>
        <div className="axis-widget"><span className="axis-y">Y</span><span className="axis-x">X</span><span className="axis-z">Z</span></div>
      </section>

      <section className="editor">
        <div className="tool-row">
          <button className={tool === 'move' ? 'tool active' : 'tool'} onClick={() => setTool('move')}><Move size={17}/><span>Move</span></button>
          <button className={tool === 'rotate' ? 'tool active' : 'tool'} onClick={() => setTool('rotate')}><Rotate3D size={17}/><span>Rotate</span></button>
          <button className={tool === 'scale' ? 'tool active' : 'tool'} onClick={() => setTool('scale')}><Scaling size={17}/><span>Scale</span></button>
          <div className="tool-divider" />
          <button className="tool danger" onClick={deleteSelected} disabled={!selectedId}><Trash2 size={17}/><span>Delete</span></button>
        </div>

        <div className="panel-tabs">
          <button className={panel === 'create' ? 'tab active' : 'tab'} onClick={() => setPanel('create')}><Box size={16}/> Add</button>
          <button className={panel === 'scene' ? 'tab active' : 'tab'} onClick={() => setPanel('scene')}><Layers size={16}/> Scene ({objects.length})</button>
          <button className={panel === 'properties' ? 'tab active' : 'tab'} onClick={() => setPanel('properties')}><Settings2 size={16}/> Properties</button>
        </div>

        {panel === 'create' && <div className="create-grid">
          {Object.keys(primitiveTypes).map((type) => <button key={type} className="create-card" onClick={() => addObject(type)}>
            {type === 'Cube' ? <Box/> : type === 'Sphere' ? <Sphere/> : type === 'Cylinder' ? <Cylinder/> : type === 'Cone' ? <Cone/> : <Circle/>}
            <span>{type}</span>
          </button>)}
        </div>}

        {panel === 'scene' && <div className="scene-list">
          {objects.length === 0 && <p className="empty-state">Your scene is empty. Add a primitive to start.</p>}
          {objects.map((item) => <button key={item.id} className={selectedId === item.id ? 'scene-item selected' : 'scene-item'} onClick={() => selectObject(item.id)}>
            <Box size={16}/><span>{item.name}</span><small>{item.id.slice(0, 5)}</small>
          </button>)}
        </div>}

        {panel === 'properties' && <div className="properties-panel">
          {!selected && <p className="empty-state">Select an object to inspect it.</p>}
          {selected && <><strong>{selected.name}</strong><p className="property-note">Selected object · Transform tools are being built next.</p>
            <div className="property-values"><span>Position</span><code>{selected.mesh.position.toArray().map(v => v.toFixed(2)).join(', ')}</code></div>
            <div className="property-values"><span>Scale</span><code>{selected.mesh.scale.toArray().map(v => v.toFixed(2)).join(', ')}</code></div>
          </>}
        </div>}
      </section>

      <footer className="statusbar"><span>{status}</span><span>BLENDER MOBILE · 0.1.1</span></footer>

      {showMcp && <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget) setShowMcp(false); }}>
        <section className="mcp-modal" role="dialog" aria-modal="true" aria-labelledby="mcp-title">
          <div className="mcp-modal-head">
            <div><div className="mcp-kicker">EXTERNAL TOOL BRIDGE</div><h2 id="mcp-title">Rustudio MCP</h2></div>
            <button className="icon-button" onClick={() => setShowMcp(false)} aria-label="Close"><X size={18}/></button>
          </div>
          <p className="mcp-explainer">Connect Blender Mobile to Rustudio. The endpoint identifies the MCP server; the bearer token authenticates and authorizes requests.</p>
          <label className="mcp-label">MCP endpoint</label>
          <input className="mcp-input" value={mcpUrl} onChange={(event) => setMcpUrl(event.target.value)} autoCapitalize="none" spellCheck="false"/>
          <label className="mcp-label">MCP reference ID <span>· identifier only</span></label>
          <input className="mcp-input" value={mcpReference} onChange={(event) => setMcpReference(event.target.value)} autoCapitalize="none" spellCheck="false"/>
          <label className="mcp-label">Bearer token <span>· keep private</span></label>
          <input className="mcp-input" type="password" value={bearer} onChange={(event) => setBearer(event.target.value)} placeholder="Paste your Rustudio bearer token" autoCapitalize="none" autoComplete="off" spellCheck="false"/>
          <div className={`mcp-status ${mcpState}`}>
            {mcpState === 'connected' ? <ShieldCheck size={16}/> : mcpState === 'connecting' ? <RefreshCw size={16} className="spin"/> : <PlugZap size={16}/>}
            <span>{mcpMessage}</span>
          </div>
          {mcpTools.length > 0 && <div className="mcp-tool-list"><strong>Available Rustudio tools</strong>{mcpTools.map(item => <div className="mcp-tool" key={item.name}><code>{item.name}</code>{item.description && <small>{item.description}</small>}</div>)}</div>}
          <div className="mcp-actions">
            {mcpState === 'connected' && <button className="mcp-disconnect" onClick={disconnectRustudio}>Disconnect</button>}
            <button className="mcp-connect" onClick={connectRustudio} disabled={connecting}>{connecting ? 'Connecting…' : mcpState === 'connected' ? 'Reconnect' : 'Connect to Rustudio'}</button>
          </div>
          <p className="mcp-security">Token handling: held in app memory only; it is not saved to GitHub or browser storage. Closing or refreshing the app clears it.</p>
        </section>
      </div>}
    </main>
  );
}
