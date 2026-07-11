import { describe, it, expect } from 'vitest';
import { vec3, add, sub, mul, dist, normalize, dot, cross } from './vector.js';
describe('vector math', () => {
    it('adds two vectors', () => {
        expect(add(vec3(1, 2, 3), vec3(4, 5, 6))).toEqual({ x: 5, y: 7, z: 9 });
    });
    it('subtracts two vectors', () => {
        expect(sub(vec3(4, 5, 6), vec3(1, 2, 3))).toEqual({ x: 3, y: 3, z: 3 });
    });
    it('multiplies by scalar', () => {
        expect(mul(vec3(1, 2, 3), 2)).toEqual({ x: 2, y: 4, z: 6 });
    });
    it('calculates distance', () => {
        expect(dist(vec3(0, 0, 0), vec3(3, 4, 0))).toBe(5);
    });
    it('normalizes vectors', () => {
        const v = normalize(vec3(3, 0, 0));
        expect(v.x).toBeCloseTo(1);
        expect(v.y).toBeCloseTo(0);
        expect(v.z).toBeCloseTo(0);
    });
    it('computes dot product', () => {
        expect(dot(vec3(1, 2, 3), vec3(4, 5, 6))).toBe(32);
    });
    it('computes cross product', () => {
        expect(cross(vec3(1, 0, 0), vec3(0, 1, 0))).toEqual({ x: 0, y: 0, z: 1 });
    });
});
//# sourceMappingURL=vector.test.js.map