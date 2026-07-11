export interface Vec3 {
    x: number;
    y: number;
    z: number;
}
export declare function vec3(x: number, y: number, z: number): Vec3;
export declare function add(a: Vec3, b: Vec3): Vec3;
export declare function sub(a: Vec3, b: Vec3): Vec3;
export declare function mul(v: Vec3, s: number): Vec3;
export declare function dist(a: Vec3, b: Vec3): number;
export declare function length(v: Vec3): number;
export declare function normalize(v: Vec3): Vec3;
export declare function cross(a: Vec3, b: Vec3): Vec3;
export declare function dot(a: Vec3, b: Vec3): number;
export declare function floor(v: Vec3): Vec3;
export declare function clone(v: Vec3): Vec3;
//# sourceMappingURL=vector.d.ts.map