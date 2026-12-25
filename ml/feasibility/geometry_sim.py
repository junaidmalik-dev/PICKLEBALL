"""Phase 0 geometry study: what one phone can resolve on a pickleball court.
SIMULATION ONLY. Pinhole camera, no lens distortion, no motion blur in the
noise model, no occlusion, no drag. Results are a best case, not accuracy.
Court: x = lateral (0 is centre line), y = 0 near baseline .. 13.41 far baseline.
Run: python geometry_sim.py
"""
import numpy as np
rng = np.random.default_rng(7)
L, HALF, NVZ, NET, R = 13.41, 3.048, 2.134, 6.706, 0.037
W, H = 1920, 1080

def camera(pos, target, hfov):
    pos = np.array(pos, float); f = W/2/np.tan(np.radians(hfov)/2)
    z = np.array(target, float)-pos; z /= np.linalg.norm(z)
    x = np.cross(z, [0, 0, 1.]); x /= np.linalg.norm(x)
    return pos, np.stack([x, np.cross(z, x), z]), f

def project(cam, P):
    pos, Rm, f = cam; c = (np.asarray(P, float)-pos) @ Rm.T
    return np.stack([f*c[..., 0]/c[..., 2]+W/2, f*c[..., 1]/c[..., 2]+H/2], -1)

def to_plane(cam, uv, z):
    pos, Rm, f = cam
    d = np.stack([(uv[..., 0]-W/2)/f, (uv[..., 1]-H/2)/f, np.ones(uv.shape[:-1])], -1) @ Rm
    return pos+d*((z-pos[2])/d[..., 2])[..., None]

def court_visible(cam):
    c = np.array([[x, y, 0] for x in (-HALF, HALF) for y in (0, L)])
    p = project(cam, c); return bool((p > 0).all() and (p[:, 0] < W).all() and (p[:, 1] < H).all())

MOUNTS = {
 'A baseline, 4.6 m back, 1.5 m high, main lens': camera((0, -4.6, 1.5), (0, 5.5, 0), 68),
 'B baseline, 4.6 m back, 2.5 m high, main lens': camera((0, -4.6, 2.5), (0, 4.5, 0), 68),
 'C baseline, 4.6 m back, 4.0 m high, main lens': camera((0, -4.6, 4.0), (0, 4.5, 0), 68),
 'D baseline, 2.2 m back, 1.5 m high, ultra-wide': camera((0, -2.2, 1.5), (0, 5.5, 0), 104),
 'E side of court at net, 6 m out, 2.5 m high, ultra-wide': camera((-HALF-6, NET, 2.5), (0, NET, 0), 104),
}
SPOTS = {  # point on the line, unit normal of the line
 'near baseline': ((1.5, 0), (0, 1)), 'far kitchen line': ((1.5, NET+NVZ), (0, 1)),
 'far baseline': ((1.5, L), (0, 1)), 'far sideline': ((HALF, L-2), (1, 0)),
 'near sideline': ((HALF, 2), (1, 0)),
}

def static_table():
    print('\n## Ball width (px) and ground distance covered by 1 px, across each line (cm)')
    for m, cam in MOUNTS.items():
        print(f'\n{m}; whole court in frame: {court_visible(cam)}')
        for s, ((x, y), n) in SPOTS.items():
            P = np.array([x, y, R]); depth = ((P-cam[0]) @ cam[1].T)[2]
            n3 = np.array([*n, 0]); t3 = np.array([n[1], n[0], 0])  # across and along the line
            along = project(cam, P+.01*t3)-project(cam, P-.01*t3); along /= np.linalg.norm(along)
            step = project(cam, P+.01*n3)-project(cam, P-.01*n3)
            d = abs(step[0]*along[1]-step[1]*along[0])  # pixels moved away from the line itself
            print(f'  {s:17s} ball {2*R*cam[2]/depth:5.1f} px   1 px = {2/d:5.1f} cm')

def blur_table():
    print('\n## Motion blur in ball diameters (speed x shutter / 7.4 cm) and travel between frames (cm)')
    for v in (5, 10, 20):
        print(f'  {v:2d} m/s ({v*2.237:.0f} mph): '+', '.join(f'1/{s}s={v/s/(2*R):.1f}' for s in (60, 120, 250, 500, 1000, 2000)),
              '| travel', ', '.join(f'{f}fps={100*v/f:.0f}' for f in (30, 60, 120, 240)))

def bounce(cam, spot, n, fps, sigma, speed, trials=300, k=6):
    """Recover the bounce from k noisy ball centres each side; error across the line, cm."""
    g = 9.81; (x0, y0) = spot
    ph = rng.random(trials)/fps
    t = -ph[:, None]+np.arange(-k+1, k+1)[None]/fps          # bounce at t=0
    sy = 1. if y0 > NET or n[0] else -1.                      # shots travel away from the net
    ang = rng.uniform(-.2, .2, trials); vx, vy = speed*np.sin(ang), sy*speed*np.cos(ang)
    vz = rng.uniform(3, 5, trials); after = t > 0
    ret = np.where(after, .7, 1.)
    z = np.where(after, .65*vz[:, None]*t-.5*g*t*t, -vz[:, None]*t-.5*g*t*t)+R
    P = np.stack([x0+vx[:, None]*ret*t, y0+vy[:, None]*ret*t, z], -1)
    uv = project(cam, P)+rng.normal(0, sigma, P.shape[:2]+(2,))
    best = np.full(trials, np.inf); p0 = np.zeros((trials, 2))
    for a in np.linspace(0.02, .98, 25):                      # candidate bounce time in the central gap
        dt = t-(t[:, k-1]+a/fps)[:, None]; pre, post = np.minimum(dt, 0)*fps, np.maximum(dt, 0)*fps
        A = np.stack([np.ones_like(dt), pre, pre**2, post, post**2], -1); At = A.transpose(0, 2, 1)
        c = np.linalg.solve(At @ A, At @ uv); e = ((A @ c-uv)**2).sum((1, 2))
        b = e < best; best[b] = e[b]; p0[b] = c[b, 0]
    err = (to_plane(cam, p0, R)[:, :2]-np.array(spot)) @ np.array(n)*100
    return np.median(np.abs(err)), np.percentile(np.abs(err), 95)

def bounce_table():
    print('\n## Simulated bounce position error across the line, cm: median / 95th percentile (10 m/s)')
    for m, cam in MOUNTS.items():
        print('\n'+m)
        for s, (p, n) in SPOTS.items():
            row = [f'{f}fps,{sg}px: '+'%.1f/%.1f' % bounce(cam, p, n, f, sg, 10) for f in (30, 60, 120) for sg in (.5, 1.5)]
            print(f'  {s:17s} '+' | '.join(row))

def airborne():
    print('\n## False ground offset if a ball in the air is mapped straight to the court (cm)')
    for m in list(MOUNTS)[:3]:
        cam = MOUNTS[m]
        print(' ', m, {f'{int(h*100)}cm up': round(float(100*(to_plane(cam, project(cam, [1.5, L, h]), 0)[1]-L))) for h in (R, .1, .3)})

def calib():
    print('\n## Court-corner tapping error carried into ground position, cm (95th pct across the line)')
    K = np.array([[x, y] for x in (-HALF, 0, HALF) for y in (0, NET-NVZ, NET+NVZ, L)], float)
    def H_(uv, XY):
        s = np.array([1000, 1000.]); u = uv/s; A = []
        for (a, b), (X, Y) in zip(u, XY):
            A += [[a, b, 1, 0, 0, 0, -X*a, -X*b, -X], [0, 0, 0, a, b, 1, -Y*a, -Y*b, -Y]]
        return np.linalg.svd(np.array(A))[2][-1].reshape(3, 3)
    for m, cam in MOUNTS.items():
        uv = project(cam, np.c_[K, np.zeros(len(K))]); out = {s: [] for s in SPOTS}
        for _ in range(300):
            Hm = H_(uv+rng.normal(0, 1.5, uv.shape), K)
            for s, (p, n) in SPOTS.items():
                q = Hm @ np.r_[project(cam, [*p, 0])/1000, 1]; out[s].append(abs((q[:2]/q[2]-p) @ np.array(n))*100)
        print(' ', m, {s: round(float(np.percentile(v, 95)), 1) for s, v in out.items()})

if __name__ == '__main__':
    static_table(); blur_table(); airborne(); calib(); bounce_table()
