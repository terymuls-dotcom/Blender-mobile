# Blender Mobile

A mobile-first 3D creation workspace with an MCP server for AI-assisted scene editing.

> Independent project. Not affiliated with or endorsed by the Blender Foundation. This project is not a Blender port and does not include Blender source code.

## Project goals

- Touch-first 3D viewport designed for Android phones first.
- Create and manipulate basic 3D objects.
- Scene hierarchy and object properties.
- Export scenes as glTF/GLB.
- MCP server so compatible AI clients can inspect and edit scenes through explicitly exposed tools.

## Architecture

- `app/`: React + Vite + Three.js mobile web application.
- `mcp-server/`: Python MCP server and scene bridge.
- The first milestone is a working mobile 3D editor prototype. Native Android packaging and a secure MCP connection are later milestones.

## Development

### App

```sh
cd app
npm install
npm run dev -- --host 0.0.0.0
```

### MCP server

```sh
cd mcp-server
python -m venv .venv
# Activate the virtual environment, then:
pip install -r requirements.txt
python server.py
```

The initial MCP server uses stdio transport. Do not expose an unauthenticated MCP endpoint to the public internet.

## License

MIT for the original application and MCP integration code. Third-party dependencies retain their own licenses.
