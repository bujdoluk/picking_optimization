export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export function calculateDistance(a: Point3D, b: Point3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
