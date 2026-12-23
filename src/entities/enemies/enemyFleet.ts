import * as THREE from 'three'

const _sphere = new THREE.Sphere()

/** A seated enemy's mesh and the layers it draws on whenever it draws itself. */
export interface FleetSeat {
  mesh: THREE.Mesh
  layers: number
}

/**
 * Every live enemy of one kind in a single draw call (#1108): a level 7 wave puts 30 drones on screen, one draw each
 * as plain meshes. Each enemy keeps its own mesh (hit tests, the kill pop's flash, `drawnCentre`), off every camera's
 * layers while the fleet draws it. The fleet gathers its instances as the renderer updates the scene's matrices, so
 * they follow every transform made before the draw: one per enemy shown plain, a waiting or hidden one left out, a
 * flashed one or one past the fleet's size drawing itself. In the scene while it has a seat; ShaderWarmup compiles
 * the instanced program of every fleet its world's asset modules list (`World.warmup`). Never culled unless
 * its world sets `frustumCulled`: then by one sphere round all its instances (#2365).
 */
export class EnemyFleet extends THREE.InstancedMesh {
  private readonly seats: FleetSeat[] = []
  /** Each instance's echo outline (#1410), from its mesh's `userData.echo`: the geometry's `instanceEcho`, on a fleet built with it. */
  private readonly echo?: THREE.InstancedBufferAttribute

  /** Round the gathered instances; assigned to `boundingSphere` at each gather, since `testing/lineOfSight.ts` clears that. */
  private readonly reach = new THREE.Sphere()

  constructor(geometry: THREE.BufferGeometry, readonly plain: THREE.Material, size: number, echo = false) {
    super(geometry, plain, size)
    this.count = 0
    this.frustumCulled = false
    geometry.computeBoundingSphere()
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    if (echo) {
      this.echo = new THREE.InstancedBufferAttribute(new Float32Array(size), 1).setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute('instanceEcho', this.echo)
    }
  }

  /** Never in the way of a sight line or a hit: each enemy is judged by its own mesh. */
  override raycast() {}

  join(mesh: THREE.Mesh, scene: THREE.Object3D): FleetSeat {
    const seat = { mesh, layers: mesh.layers.mask }
    this.seats.push(seat)
    if (this.parent !== scene) scene.add(this)
    return seat
  }

  leave(seat: FleetSeat) {
    this.seats.splice(this.seats.indexOf(seat), 1)
    seat.mesh.layers.mask = seat.layers
    if (this.seats.length === 0) {
      this.count = 0
      this.removeFromParent()
    }
  }

  override updateMatrixWorld(force?: boolean) {
    super.updateMatrixWorld(force)
    this.count = 0
    this.boundingSphere = this.reach.makeEmpty()
    for (let i = 0; i < this.seats.length; i++) {
      const seat = this.seats[i]
      const { mesh } = seat
      let shown = mesh.material === this.plain && this.count < this.instanceMatrix.count
      for (let o: THREE.Object3D | null = mesh; shown && o; o = o.parent) shown = o.visible
      if (!shown) {
        mesh.layers.mask = seat.layers
        continue
      }
      // The scene may reach this mesh after the fleet: bring its world matrix up to date first.
      mesh.updateWorldMatrix(true, false)
      this.echo?.setX(this.count, mesh.userData.echo ?? 0)
      this.setMatrixAt(this.count++, mesh.matrixWorld)
      this.reach.union(_sphere.copy(this.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld))
      mesh.layers.mask = 0
    }
    this.instanceMatrix.needsUpdate = true
    if (this.echo) this.echo.needsUpdate = true
  }
}
