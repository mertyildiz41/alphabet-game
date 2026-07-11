// Lightweight 3D vector math utilities
export function vec3(x, y, z) {
    return { x, y, z };
}
export function add(a, b) {
    return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}
export function sub(a, b) {
    return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
export function mul(v, s) {
    return { x: v.x * s, y: v.y * s, z: v.z * s };
}
export function dist(a, b) {
    return Math.sqrt((a.x - b.x) ** 2 +
        (a.y - b.y) ** 2 +
        (a.z - b.z) ** 2);
}
export function length(v) {
    return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}
export function normalize(v) {
    const len = length(v);
    if (len === 0)
        return { x: 0, y: 0, z: 0 };
    return { x: v.x / len, y: v.y / len, z: v.z / len };
}
export function cross(a, b) {
    return {
        x: a.y * b.z - a.z * b.y,
        y: a.z * b.x - a.x * b.z,
        z: a.x * b.y - a.y * b.x,
    };
}
export function dot(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
}
export function floor(v) {
    return { x: Math.floor(v.x), y: Math.floor(v.y), z: Math.floor(v.z) };
}
export function clone(v) {
    return { x: v.x, y: v.y, z: v.z };
}
//# sourceMappingURL=vector.js.map