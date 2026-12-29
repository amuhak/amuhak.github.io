"""What each room sees through its window. The picture is taken from the walk's street (scene/outside.py), so that the card in the room and the camera in the street agree: same rectangle, same eye.
room: the wall the card is parallel to ('y' ahead, 'x' to the left), its distance along that axis, the card's extent across and up, the eye in the room; then the eye in the street, what it looks at, and how much wider than life it sees."""
import os; ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
VIEWS = {
    'arcade':   ('y', 8.0, (-8.0, -1.2), (-.1, 4.1), (0, -1.15, 1.37), (-12.4, -17.5, 2.0), (17, -31.6), 1.25),       # the post office and Kasumi Optics
    'workshop': ('y', 6.0, (-6.5, -1.8), (-.4, 4.3), (.25, -1.24, 1.20), (-12.4, -35.0, 2.0), (17, -48.5), 1.25),     # the station
    'jobs':     ('y', 7.0, (.9, 5.9), (.2, 5.2), (0, -1.1, 1.15), (-12.4, -51.0, 2.0), (17, -66.0), 1.9),           # the night school
    'school':   ('x', -6.2, (5.2, 17.2), (-1.8, 6.8), (0, -4.6, 1.45), (12.4, -37.0, 4.6), (-17, -52.5), 1.15),       # the other side of the street: the workshop
}
def path(name): return f'{ROOT}/.work/outside_{name}.exr'
def card(b, name, mat='outside'):
    ax, d, (u0, u1), (z0, z1) = VIEWS[name][:4]; P = [(u0, d, z0), (u1, d, z0), (u1, d, z1), (u0, d, z1)]; b.nquad(*[(p[1], p[0], p[2]) if ax == 'x' else p for p in P], mat)
