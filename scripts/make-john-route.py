"""Simplifies the road-trip GPX into public/john/route.json ([[lng, lat], ...]).
Usage: python3 scripts/make-john-route.py path/to/lil_road_trip.gpx"""
import json, math, re, sys

pts = [(float(lng), float(lat)) for lat, lng in re.findall(r'<trkpt lat="([-\d.]+)" lon="([-\d.]+)"', open(sys.argv[1]).read())]
LAT = math.radians(pts[0][1])
xy = [(lng * 111320 * math.cos(LAT), lat * 110540) for lng, lat in pts]
TOL = 6.0  # meters

def dp(first, last, keep):
    stack = [(first, last)]
    while stack:
        a, b = stack.pop()
        ax, ay = xy[a]; bx, by = xy[b]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy) or 1e-9
        far, idx = 0.0, -1
        for i in range(a + 1, b):
            d = abs(dy * (xy[i][0] - ax) - dx * (xy[i][1] - ay)) / norm
            if d > far:
                far, idx = d, i
        if far > TOL:
            keep.add(idx)
            stack += [(a, idx), (idx, b)]

keep = {0, len(pts) - 1}
dp(0, len(pts) - 1, keep)
out = [[round(pts[i][0], 5), round(pts[i][1], 5)] for i in sorted(keep)]
json.dump(out, open('public/john/route.json', 'w'), separators=(',', ':'))
print(len(pts), '->', len(out))
