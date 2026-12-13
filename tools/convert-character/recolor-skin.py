# Recolours the character's skin to a target colour. Usage:
#   python3 recolor-skin.py in.png out.png B06C49 [mask.png]
# The average skin colour is moved to the target; shading and detail are kept,
# and already-light areas (palms) move less. Skin is picked by colour (warm
# brown, clearly saturated), so hair, top, trousers and shoes are untouched.
# Needs: opencv-python, scikit-image, numpy.
import sys, numpy as np, cv2
from skimage import color
src, out, target = sys.argv[1], sys.argv[2], sys.argv[3].lstrip('#')
bgr = cv2.imread(src, cv2.IMREAD_COLOR); rgb = bgr[..., ::-1].astype(np.float32) / 255
hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV_FULL).astype(np.float32)
h = hsv[..., 0] * 360 / 255; s = hsv[..., 1] / 255; v = hsv[..., 2] / 255
def ramp(x, a, b): return np.clip((x - a) / (b - a), 0, 1)
m = ramp(h, 6, 12) * (1 - ramp(h, 36, 44)) * ramp(s, 0.22, 0.32) * (1 - ramp(s, 0.80, 0.90)) * ramp(v, 0.06, 0.12) * (1 - ramp(v, 0.80, 0.90))
m = cv2.GaussianBlur(m, (0, 0), 1.5)
lab = color.rgb2lab(rgb)
core = m > 0.9                                   # confidently-skin pixels define the current tone
cur = np.median(lab[core], axis=0)
tgt = color.rgb2lab(np.array([[[int(target[i:i+2], 16) / 255 for i in (0, 2, 4)]]]))[0, 0]
d = tgt - cur
L = lab[..., 0]
fade = np.clip((100 - L) / (100 - cur[0]), 0, 1)  # lighter areas (palms) get a smaller shift
lab[..., 0] += m * d[0] * fade
lab[..., 1] += m * d[1]
lab[..., 2] += m * d[2]
new = np.clip(color.lab2rgb(lab), 0, 1)
cv2.imwrite(out, (new[..., ::-1] * 255 + 0.5).astype(np.uint8))
res = color.rgb2lab(new)[core]; r = color.lab2rgb(np.median(res, axis=0)[None, None])[0, 0]
print("skin before: #%02x%02x%02x" % tuple(int(x * 255 + .5) for x in color.lab2rgb(cur[None, None])[0, 0]),
      " after: #%02x%02x%02x" % tuple(int(x * 255 + .5) for x in r), " target: #" + target.lower())
if len(sys.argv) > 4: cv2.imwrite(sys.argv[4], (m * 255).astype(np.uint8))
