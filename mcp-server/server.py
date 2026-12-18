"""MCP tools for a Blender Mobile scene.

This first version exposes a small in-memory scene model over stdio.
The next integration milestone will connect these tools to the live app
through an authenticated local bridge.
"""
from __future__ import annotations

import json
from typing import Any
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("Blender Mobile")
scene: dict[str, dict[str, Any]] = {}


@mcp.tool()
def list_objects() -> str:
    """List all objects currently known to the MCP scene bridge."""
    return json.dumps(list(scene.values()), indent=2)


@mcp.tool()
def create_object(name: str, shape: str = "cube") -> str:
    """Create a primitive scene object. Supported shapes: cube, sphere, cylinder, cone, torus."""
    allowed = {"cube", "sphere", "cylinder", "cone", "torus"}
    normalized = shape.lower()
    if normalized not in allowed:
        raise ValueError(f"Unsupported shape. Choose one of: {', '.join(sorted(allowed))}")
    import uuid
    object_id = str(uuid.uuid4())
    scene[object_id] = {
        "id": object_id,
        "name": name[:80],
        "shape": normalized,
        "position": [0.0, 0.0, 0.0],
        "rotation": [0.0, 0.0, 0.0],
        "scale": [1.0, 1.0, 1.0],
        "color": "#e99a70",
    }
    return json.dumps(scene[object_id])


@mcp.tool()
def set_transform(object_id: str, position: list[float] | None = None,
                  rotation: list[float] | None = None,
                  scale: list[float] | None = None) -> str:
    """Set an object's position, rotation (radians), and/or scale using three-number arrays."""
    if object_id not in scene:
        raise ValueError("Object not found")
    for key, value in (("position", position), ("rotation", rotation), ("scale", scale)):
        if value is not None:
            if len(value) != 3:
                raise ValueError(f"{key} must contain exactly three numbers")
            if not all(isinstance(n, (int, float)) for n in value):
                raise ValueError(f"{key} values must be numeric")
            scene[object_id][key] = [float(n) for n in value]
    return json.dumps(scene[object_id])


@mcp.tool()
def delete_object(object_id: str) -> str:
    """Delete an object from the MCP scene model."""
    if object_id not in scene:
        raise ValueError("Object not found")
    removed = scene.pop(object_id)
    return json.dumps({"deleted": removed["id"], "name": removed["name"]})


if __name__ == "__main__":
    mcp.run(transport="stdio")
