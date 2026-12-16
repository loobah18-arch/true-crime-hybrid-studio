// Pure C++17 + OpenMP wet-road night chase (Style 3 engine) upgraded with Style 2 car colors!
// Silver fleeing sedan (#c2cbd9) + Navy/white-cabin patrol cruiser (#1f2c42 / #e8edf5).
// Renders two seamless clips: cpp_chase (f0..fChase-1) and cpp_pit (fChase..fTotal-1).
// Usage: ./chase <chase_frames> <pit_frames> <fps> <out_raw_chase_and_pit_pipe>

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>

static inline float clampf(float x, float a = 0.0f, float b = 1.0f) { return x < a ? a : (x > b ? b : x); }
static inline float lerpf(float a, float b, float t) { return a + (b - a) * t; }
static inline float smoothf(float t) { t = clampf(t); return t * t * (3.0f - 2.0f * t); }

struct Vec3 {
    float x, y, z;
    Vec3 operator+(const Vec3& o) const { return {x + o.x, y + o.y, z + o.z}; }
    Vec3 operator-(const Vec3& o) const { return {x - o.x, y - o.y, z - o.z}; }
    Vec3 operator*(float s) const { return {x * s, y * s, z * s}; }
};

static inline float dot3(const Vec3& a, const Vec3& b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline Vec3 norm3(const Vec3& a) { float l = std::sqrt(dot3(a, a)) + 1e-8f; return {a.x / l, a.y / l, a.z / l}; }
static inline Vec3 cross3(const Vec3& a, const Vec3& b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float hash21(float x, float y) { float h = std::sin(x * 127.1f + y * 311.7f) * 43758.5453123f; return h - std::floor(h); }

static float vnoise(float x, float y) {
    float ix = std::floor(x), iy = std::floor(y);
    float fx = x - ix, fy = y - iy;
    fx = fx * fx * (3.0f - 2.0f * fx);
    fy = fy * fy * (3.0f - 2.0f * fy);
    return lerpf(lerpf(hash21(ix, iy), hash21(ix + 1, iy), fx), lerpf(hash21(ix, iy + 1), hash21(ix + 1, iy + 1), fx), fy);
}

static float sdBox(Vec3 p, Vec3 b) {
    Vec3 q = {std::fabs(p.x) - b.x, std::fabs(p.y) - b.y, std::fabs(p.z) - b.z};
    Vec3 qm = {std::max(q.x, 0.0f), std::max(q.y, 0.0f), std::max(q.z, 0.0f)};
    return std::sqrt(dot3(qm, qm)) + std::min(std::max(q.x, std::max(q.y, q.z)), 0.0f);
}

struct CarState { float x, z, yaw; bool police, brake; };

static Vec3 toLocal(Vec3 p, const CarState& c) {
    float dx = p.x - c.x, dz = p.z - c.z;
    float co = std::cos(-c.yaw), si = std::sin(-c.yaw);
    return {dx * co - dz * si, p.y, dx * si + dz * co};
}

// Style 2 crisp boxy sedan/cruiser proportions
static float sdCar(Vec3 p, const CarState& c, int& part) {
    Vec3 lp = toLocal(p, c);
    float dBody = sdBox({lp.x, lp.y - 0.56f, lp.z}, {0.96f, 0.34f, 2.12f}) - 0.06f;
    float dCab = sdBox({lp.x, lp.y - 1.12f, lp.z - 0.14f}, {0.80f, 0.28f, 1.08f}) - 0.06f;
    float d = std::min(dBody, dCab);
    part = (dCab < dBody) ? 2 : 1; // 1=lower body, 2=cabin
    // Dark window band
    if (part == 2 && lp.y > 0.96f && lp.y < 1.30f && std::fabs(lp.z - 0.14f) < 0.96f && std::fabs(lp.x) > 0.72f) part = 5;
    if (part == 2 && lp.y > 0.96f && lp.y < 1.30f && std::fabs(lp.z - 0.14f) > 0.96f) part = 5;
    if (c.police) {
        float dBar = sdBox({lp.x, lp.y - 1.50f, lp.z - 0.08f}, {0.52f, 0.08f, 0.14f});
        if (dBar < d) { d = dBar; part = (lp.x < 0.0f) ? 3 : 4; }
    }
    return d;
}

static float roadCurve(float z) { return 2.8f * std::sin(z * 0.025f) + 1.0f * std::cos(z * 0.012f); }

static void addGlow(Vec3& col, Vec3 ro, Vec3 rd, Vec3 lp, Vec3 lcol, float radius) {
    Vec3 oc = lp - ro;
    float proj = dot3(oc, rd);
    if (proj <= 0.05f) return;
    Vec3 diff = (ro + rd * proj) - lp;
    float d2 = dot3(diff, diff);
    float g = (radius * radius) / (d2 + radius * radius * 0.25f + 0.002f);
    col = col + lcol * (g / (1.0f + 0.0012f * proj * proj));
}

int main(int argc, char** argv) {
    const int W = 1280, H = 720;
    int chaseFrames = (argc > 1) ? std::atoi(argv[1]) : 336;
    int pitFrames = (argc > 2) ? std::atoi(argv[2]) : 300;
    float fps = (argc > 3) ? static_cast<float>(std::atof(argv[3])) : 30.0f;
    int total = chaseFrames + pitFrames;
    std::vector<uint8_t> buf(W * H * 3);
    float baseZ = 0.0f;

    for (int fi = 0; fi < total; ++fi) {
        bool isPit = fi >= chaseFrames;
        float u = isPit ? (float(fi - chaseFrames) / std::max(1, pitFrames - 1)) : (float(fi) / std::max(1, chaseFrames - 1));
        float t = fi / fps;
        float siren = std::sin(t * 14.5f);
        float redPow = (siren > 0.0f) ? (0.45f + 0.55f * siren) : 0.08f;
        float bluePow = (siren <= 0.0f) ? (0.45f - 0.55f * siren) : 0.08f;

        float speed = isPit ? lerpf(38.0f, 0.0f, smoothf(clampf((u - 0.37f) / 0.48f))) : 44.0f;
        baseZ += speed / fps;
        float rcx = roadCurve(baseZ);

        CarState suspect{0, 0, 0, false, false};
        CarState cop1{0, 0, 0, true, false};
        CarState cop2{0, 0, 0, true, false};
        CarState oncoming{0, 0, 0, false, false};

        if (!isPit) {
            float weave = std::sin(u * 3.14159f * 2.5f) * 2.7f;
            suspect.z = baseZ + 10.5f;
            suspect.x = roadCurve(suspect.z) + weave;
            suspect.yaw = std::cos(u * 3.14159f * 2.5f) * 0.14f;
            cop1.z = baseZ + 2.3f;
            cop1.x = roadCurve(cop1.z) + weave * 0.72f;
            cop1.yaw = suspect.yaw * 0.7f;
            cop2.z = baseZ - 6.2f;
            cop2.x = roadCurve(cop2.z) - 2.0f;
            oncoming.z = baseZ + 44.0f - std::fmod(t * 28.0f, 70.0f);
            oncoming.x = roadCurve(oncoming.z) - 3.6f;
        } else {
            if (u <= 0.37f) {
                float p = smoothf(u / 0.37f);
                suspect.z = baseZ + 9.0f; suspect.x = roadCurve(suspect.z) + 0.8f;
                cop1.z = baseZ + lerpf(2.2f, 6.1f, p); cop1.x = roadCurve(cop1.z) + lerpf(-1.5f, -0.55f, p); cop1.yaw = lerpf(0.0f, 0.20f, p);
                cop2.z = baseZ - 5.2f; cop2.x = roadCurve(cop2.z) + 2.4f;
            } else {
                float su = smoothf(clampf((u - 0.37f) / 0.48f));
                suspect.z = baseZ + 9.0f + su * 2.8f; suspect.x = roadCurve(suspect.z) + lerpf(0.8f, 4.4f, su); suspect.yaw = lerpf(0.0f, 2.55f, su); suspect.brake = true;
                cop1.z = baseZ + lerpf(6.1f, 5.2f, su); cop1.x = roadCurve(cop1.z) + lerpf(-0.55f, -0.35f, su); cop1.yaw = lerpf(0.20f, 0.12f, su); cop1.brake = true;
                cop2.z = baseZ + lerpf(-5.2f, 11.4f, su); cop2.x = roadCurve(cop2.z) + lerpf(2.4f, 0.4f, su); cop2.yaw = lerpf(0.0f, -0.26f, su); cop2.brake = true;
            }
            oncoming.z = baseZ - 40.0f; oncoming.x = 24.0f;
        }

        Vec3 ro, ta;
        if (!isPit) {
            ro = {cop1.x + std::sin(t * 2.6f) * 0.1f - 1.35f, 1.05f, cop1.z + 1.15f};
            ta = {suspect.x, 0.72f, suspect.z + 1.5f};
        } else {
            ro = {rcx - 5.4f, 3.6f, baseZ - 1.9f};
            ta = {suspect.x * 0.6f + cop1.x * 0.4f, 0.7f, suspect.z - 1.1f};
        }
        Vec3 fwd = norm3(ta - ro);
        Vec3 right = norm3(cross3(fwd, {0, 1, 0}));
        Vec3 up = cross3(right, fwd);
        const CarState cars[4] = {suspect, cop1, cop2, oncoming};

        Vec3 tailL = {suspect.x - 0.64f * std::cos(suspect.yaw) + 2.08f * std::sin(suspect.yaw), 0.64f, suspect.z - 0.64f * std::sin(suspect.yaw) - 2.08f * std::cos(suspect.yaw)};
        Vec3 tailR = {suspect.x + 0.64f * std::cos(suspect.yaw) + 2.08f * std::sin(suspect.yaw), 0.64f, suspect.z + 0.64f * std::sin(suspect.yaw) - 2.08f * std::cos(suspect.yaw)};
        Vec3 c1R = {cop1.x - 0.30f, 1.52f, cop1.z}, c1B = {cop1.x + 0.30f, 1.52f, cop1.z};
        Vec3 c2R = {cop2.x - 0.30f, 1.52f, cop2.z}, c2B = {cop2.x + 0.30f, 1.52f, cop2.z};
        bool sparks = (isPit && u >= 0.35f && u <= 0.60f);
        float spU = clampf((u - 0.35f) / 0.25f);

        #pragma omp parallel for schedule(static)
        for (int y = 0; y < H; ++y) {
            float py = (1.0f - 2.0f * (y + 0.5f) / H) * 0.58f;
            for (int x = 0; x < W; ++x) {
                float px = (2.0f * (x + 0.5f) / W - 1.0f) * 0.58f * (float(W) / float(H));
                Vec3 rd = norm3(fwd + right * px + up * py);

                float skyT = clampf(rd.y * 2.2f + 0.1f);
                Vec3 col = {lerpf(0.08f, 0.012f, skyT), lerpf(0.10f, 0.020f, skyT), lerpf(0.16f, 0.048f, skyT)};
                col.x += 0.09f * redPow * std::exp(-std::fabs(rd.y) * 6.0f);
                col.z += 0.10f * bluePow * std::exp(-std::fabs(rd.y) * 6.0f);

                float tHit = 95.0f, tMin = 0.25f;
                int hitPart = 0, hitCar = -1;
                Vec3 pHit = {0, 0, 0};
                for (int step = 0; step < 30; ++step) {
                    Vec3 p = ro + rd * tMin;
                    if (p.y < -0.05f || tMin > 55.0f) break;
                    float bestD = 99.0f; int bp = 0, bc = -1;
                    for (int ci = 0; ci < 4; ++ci) {
                        float d = sdCar(p, cars[ci], bp);
                        if (d < bestD) { bestD = d; bc = ci; }
                    }
                    if (bestD < 0.03f) { tHit = tMin; hitPart = bp; hitCar = bc; pHit = p; break; }
                    tMin += std::max(bestD * 0.9f, 0.12f);
                }

                float tRoad = (rd.y < -0.002f) ? (-ro.y / rd.y) : 1e6f;
                if (hitCar >= 0 && tHit < tRoad) {
                    float eps = 0.02f; int dm;
                    float d0 = sdCar(pHit, cars[hitCar], dm);
                    Vec3 n = norm3({
                        sdCar({pHit.x + eps, pHit.y, pHit.z}, cars[hitCar], dm) - d0,
                        sdCar({pHit.x, pHit.y + eps, pHit.z}, cars[hitCar], dm) - d0,
                        sdCar({pHit.x, pHit.y, pHit.z + eps}, cars[hitCar], dm) - d0,
                    });
                    float fres = std::pow(clampf(1.0f - std::fabs(dot3(n, rd))), 3.0f);
                    // Style 2 exact palette: silver sedan (#c2cbd9), dark-navy cruiser (#1f2c42) with white cabin (#e8edf5)!
                    Vec3 base;
                    if (cars[hitCar].police) base = (hitPart == 2) ? Vec3{0.84f, 0.87f, 0.92f} : Vec3{0.04f, 0.07f, 0.14f};
                    else if (hitCar == 0)    base = {0.58f, 0.63f, 0.72f};
                    else                     base = {0.14f, 0.22f, 0.30f};
                    if (hitPart == 5) base = {0.02f, 0.04f, 0.08f};
                    float ndl = clampf(dot3(n, norm3({-0.3f, 0.85f, -0.3f})));
                    col = base * (0.24f + 0.56f * ndl) + Vec3{0.25f, 0.32f, 0.45f} * fres * 0.5f;
                    col = col + Vec3{1.0f, 0.12f, 0.15f} * (redPow * 0.38f * fres) + Vec3{0.18f, 0.45f, 1.0f} * (bluePow * 0.42f * fres);
                    if (hitPart == 3) col = Vec3{2.5f, 0.14f, 0.14f} * redPow + Vec3{0.14f, 0.02f, 0.02f};
                    if (hitPart == 4) col = Vec3{0.14f, 0.55f, 2.7f} * bluePow + Vec3{0.02f, 0.04f, 0.16f};
                    Vec3 lp = toLocal(pHit, cars[hitCar]);
                    if (lp.z < -2.06f && lp.y > 0.46f && lp.y < 0.78f && std::fabs(lp.x) > 0.38f) {
                        col = {cars[hitCar].brake ? 2.8f : 1.75f, 0.09f, 0.06f};
                    }
                    float fog = std::exp(-tHit * 0.020f);
                    col = col * fog + Vec3{0.035f, 0.045f, 0.075f} * (1.0f - fog);
                } else if (tRoad > 0.0f && tRoad < 120.0f) {
                    Vec3 rp = ro + rd * tRoad;
                    float rx = rp.x - roadCurve(rp.z);
                    bool onRoad = std::fabs(rx) < 6.4f;
                    float wet = 0.45f + 0.55f * vnoise(rp.x * 0.45f, rp.z * 0.30f);
                    Vec3 rcol = onRoad ? Vec3{0.035f, 0.040f, 0.052f} : Vec3{0.015f, 0.024f, 0.018f};
                    if (onRoad) {
                        if (std::fabs(std::fabs(rx) - 5.1f) < 0.34f && std::fmod(std::fabs(rp.z), 0.9f) < 0.45f) rcol = rcol + Vec3{0.10f, 0.08f, 0.05f};
                        if (std::fabs(std::fabs(rx) - 5.6f) < 0.09f) rcol = {0.50f, 0.52f, 0.56f};
                        if (std::fabs(std::fabs(rx) - 0.14f) < 0.055f) rcol = {0.58f, 0.44f, 0.10f};
                        if ((std::fabs(std::fabs(rx) - 2.8f) < 0.07f) && std::fmod(std::fabs(rp.z), 6.0f) < 2.6f) rcol = {0.54f, 0.56f, 0.60f};
                        auto pool = [&](Vec3 lp, Vec3 lc, float rad) {
                            float dx = rp.x - lp.x, dz = rp.z - lp.z;
                            rcol = rcol + lc * (wet * rad / (dx * dx + dz * dz * 0.14f + rad * 0.35f + 0.1f));
                        };
                        pool(tailL, {1.45f, 0.08f, 0.05f}, suspect.brake ? 2.4f : 1.3f);
                        pool(tailR, {1.45f, 0.08f, 0.05f}, suspect.brake ? 2.4f : 1.3f);
                        pool(c1R, {1.35f * redPow, 0.08f * redPow, 0.10f * redPow}, 5.5f);
                        pool(c1B, {0.10f * bluePow, 0.42f * bluePow, 1.45f * bluePow}, 5.5f);
                        pool(c2R, {1.05f * redPow, 0.06f * redPow, 0.08f * redPow}, 4.8f);
                        pool(c2B, {0.08f * bluePow, 0.34f * bluePow, 1.15f * bluePow}, 4.8f);
                        float hz = rp.z - suspect.z;
                        if (hz > 0.0f && hz < 26.0f) {
                            float hx = rp.x - suspect.x;
                            rcol = rcol + Vec3{0.48f, 0.45f, 0.36f} * (std::exp(-hx * hx / (1.8f + hz * 0.25f)) * std::exp(-hz * 0.09f));
                        }
                        float zSlot = std::round(rp.z / 26.0f) * 26.0f;
                        float dzL = rp.z - zSlot, dxL = std::fabs(rx) - 6.8f;
                        rcol = rcol + Vec3{0.58f, 0.42f, 0.18f} * (std::exp(-(dxL * dxL * 0.08f + dzL * dzL * 0.05f)) * wet);
                    }
                    float fog = std::exp(-tRoad * 0.022f);
                    col = rcol * fog + Vec3{0.035f, 0.045f, 0.075f} * (1.0f - fog);
                }

                addGlow(col, ro, rd, tailL, {0.26f, 0.015f, 0.010f}, 0.42f);
                addGlow(col, ro, rd, tailR, {0.26f, 0.015f, 0.010f}, 0.42f);
                addGlow(col, ro, rd, c1R, {0.38f * redPow, 0.02f * redPow, 0.03f * redPow}, 0.65f);
                addGlow(col, ro, rd, c1B, {0.03f * bluePow, 0.12f * bluePow, 0.42f * bluePow}, 0.65f);
                addGlow(col, ro, rd, c2R, {0.26f * redPow, 0.01f * redPow, 0.02f * redPow}, 0.52f);
                addGlow(col, ro, rd, c2B, {0.02f * bluePow, 0.09f * bluePow, 0.28f * bluePow}, 0.52f);
                float zb = std::floor(ro.z / 26.0f) * 26.0f;
                for (int k = 0; k < 4; ++k) {
                    float lz = zb + k * 26.0f, lxc = roadCurve(lz);
                    addGlow(col, ro, rd, {lxc - 6.8f, 6.2f, lz}, {0.34f, 0.24f, 0.10f}, 0.42f);
                    addGlow(col, ro, rd, {lxc + 6.8f, 6.2f, lz}, {0.34f, 0.24f, 0.10f}, 0.42f);
                }
                if (sparks) {
                    for (int si = 0; si < 16; ++si) {
                        float ang = si * 0.71f + 0.2f;
                        Vec3 sp = {suspect.x - 0.5f + std::cos(ang) * spU * 2.6f, 0.45f + std::fabs(std::sin(ang)) * spU * 1.4f - spU * spU * 0.8f, suspect.z - 1.6f - spU * 1.2f};
                        addGlow(col, ro, rd, sp, {1.0f * (1.0f - spU), 0.72f * (1.0f - spU), 0.22f * (1.0f - spU)}, 0.14f);
                    }
                }
                float rU = (x + y * 0.26f) * 0.08f + t * 5.0f, rV = (y * 0.03f - x * 0.008f) + t * 24.0f;
                if (hash21(std::floor(rU), std::floor(rV)) > 0.985f && std::fabs(rU - std::floor(rU) - 0.5f) < 0.08f) col = col + Vec3{0.10f, 0.13f, 0.18f};
                float vx = (float(x) / W - 0.5f) * 1.7f, vy = (float(y) / H - 0.5f) * 1.7f;
                col = col * clampf(1.0f - 0.26f * (vx * vx + vy * vy), 0.38f, 1.0f);
                auto tm = [](float c) -> uint8_t { c = std::pow(clampf(c / (1.0f + c * 0.82f)), 1.0f / 2.2f); return static_cast<uint8_t>(clampf(c) * 255.0f + 0.5f); };
                int idx = (y * W + x) * 3;
                buf[idx] = tm(col.x); buf[idx + 1] = tm(col.y); buf[idx + 2] = tm(col.z);
            }
        }
        std::fwrite(buf.data(), 1, buf.size(), stdout);
    }
    return 0;
}
