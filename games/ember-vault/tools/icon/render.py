"""Renders the game's icon from the ruins' own statue: blender -b -P tools/icon/render.py -- out.png [size] [samples] [angle]"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

GAME = Path(__file__).resolve().parents[2]
args = sys.argv[sys.argv.index("--") + 1:]
out, size, samples = Path(args[0]).resolve(), int((args[1:2] or [512])[0]), int((args[2:3] or [256])[0])

HEAD = Vector((-0.03, 0.36, 1.47))
VIEW = math.radians(float((args[3:4] or [16])[0]))
FORWARD = Vector((-math.sin(VIEW), math.cos(VIEW), 0))
RIGHT = Vector((math.cos(VIEW), math.sin(VIEW), 0))
UP = Vector((0, 0, 1))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(GAME / "assets/models/statue.glb"))
scene = bpy.context.scene
statue = next(item for item in bpy.data.objects if item.type == "MESH")


def place(data, at, look):
    item = bpy.data.objects.new(data.name, data)
    scene.collection.objects.link(item)
    item.location = at
    item.rotation_euler = (look - at).to_track_quat("-Z", "Y").to_euler()
    return item


def lamp(at, look, power, color, width):
    data = bpy.data.lights.new("lamp", "AREA")
    data.energy, data.color, data.size = power, color, width
    place(data, at, look).visible_camera = False


# Weathered grey stone: most of the colour goes, and the grain is pushed up so the light catches it.
material = statue.data.materials[0]
nodes, links = material.node_tree.nodes, material.node_tree.links
surface = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
base = surface.inputs["Base Color"].links[0].from_socket
grey = nodes.new("ShaderNodeHueSaturation")
grey.inputs["Saturation"].default_value, grey.inputs["Value"].default_value = 0.5, 1.7
links.new(base, grey.inputs["Color"])
links.new(grey.outputs["Color"], surface.inputs["Base Color"])
noise, bump = nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeBump")
noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = 60, 12
bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.35, 0.006
links.new(noise.outputs["Fac"], bump.inputs["Height"])
if surface.inputs["Normal"].links:
    links.new(surface.inputs["Normal"].links[0].from_socket, bump.inputs["Normal"])
links.new(bump.outputs["Normal"], surface.inputs["Normal"])

# The evening sky is a painted sheet far behind him: a hazy sun just off his shoulder, dying into slate.
bpy.ops.mesh.primitive_plane_add(size=12)
sky = bpy.context.object
sky.location = HEAD + FORWARD * 5
sky.rotation_euler = (-FORWARD).to_track_quat("Z", "Y").to_euler()
paint = bpy.data.materials.new("sky")
paint.use_nodes = True
nodes, links = paint.node_tree.nodes, paint.node_tree.links
nodes.clear()
where, ramp, glow, result, away = (nodes.new(kind) for kind in ("ShaderNodeNewGeometry", "ShaderNodeValToRGB", "ShaderNodeEmission", "ShaderNodeOutputMaterial", "ShaderNodeVectorMath"))
away.operation = "DISTANCE"
away.inputs[1].default_value = sky.location + RIGHT * 0.42 + UP * -0.08
links.new(where.outputs["Position"], away.inputs[0])
# Drifting mist bends the rings of light, so the sun does not look drawn with a compass.
mist, drift = nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeMath")
mist.inputs["Scale"].default_value, mist.inputs["Detail"].default_value = 2.2, 8
drift.operation = "MULTIPLY_ADD"
drift.inputs[1].default_value = 0.34
links.new(mist.outputs["Fac"], drift.inputs[0])
links.new(away.outputs["Value"], drift.inputs[2])
spread = nodes.new("ShaderNodeMath")
spread.operation = "DIVIDE"
spread.inputs[1].default_value = 2.6
links.new(drift.outputs["Value"], spread.inputs[0])
links.new(spread.outputs["Value"], ramp.inputs["Fac"])
stops = [(0, (2.3, 1.12, 0.38, 1)), (0.265, (1.75, 0.66, 0.16, 1)), (0.31, (0.55, 0.18, 0.048, 1)), (0.5, (0.17, 0.058, 0.024, 1)), (0.85, (0.02, 0.016, 0.018, 1))]
while len(ramp.color_ramp.elements) < len(stops):
    ramp.color_ramp.elements.new(0.5)
for element, (at, color) in zip(ramp.color_ramp.elements, stops):
    element.position, element.color = at, color
links.new(ramp.outputs["Color"], glow.inputs["Color"])
links.new(glow.outputs["Emission"], result.inputs["Surface"])
sky.data.materials.append(paint)

lamp(HEAD + FORWARD * 1.4 + RIGHT * 1.3 + UP * 0.1, HEAD, 230, (1, 0.5, 0.2), 0.35)
lamp(HEAD + FORWARD * 1.3 - RIGHT * 1.5 + UP * 0.7, HEAD, 90, (1, 0.62, 0.36), 0.5)
lamp(HEAD - FORWARD * 1.6 - RIGHT * 1.7 + UP * 1.5, HEAD, 40, (1, 0.88, 0.76), 0.5)
world = scene.world = bpy.data.worlds.new("dusk")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.012, 0.013, 0.018, 1)

lens = bpy.data.cameras.new("camera")
lens.lens = 98
look = HEAD + UP * 0.035 + RIGHT * 0.025
scene.camera = place(lens, look - FORWARD * 1.95 - UP * 0.22, look)

scene.render.engine = "CYCLES"
scene.cycles.samples, scene.cycles.use_denoising = samples, True
scene.render.resolution_x = scene.render.resolution_y = size
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.render.filepath = str(out)
bpy.ops.render.render(write_still=True)
