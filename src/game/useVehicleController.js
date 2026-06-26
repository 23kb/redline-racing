import { useEffect, useRef } from 'react'
import { useRapier } from '@react-three/rapier'
import { CAR, SUSPENSION_DIR, AXLE_DIR, TUNING } from './config'

// Wraps Rapier's DynamicRayCastVehicleController — a proper raycast vehicle
// (suspension springs + per-wheel tyre friction). This is what makes it drive
// like a car instead of a sliding box. Returns a ref to the controller.
export function useVehicleController(chassisRef) {
  const { world } = useRapier()
  const controllerRef = useRef(null)

  useEffect(() => {
    const chassis = chassisRef.current
    if (!chassis || !world) return

    let controller
    try {
      // Low centre of mass — the single most important anti-flip fix. The chassis collider
      // carries the shape but no mass (density 0); mass + a low CoM are set here instead.
      const bw = CAR.half[0] * 2
      const bh = CAR.half[1] * 2
      const bd = CAR.half[2] * 2
      const m = CAR.mass
      chassis.setAdditionalMassProperties(
        m,
        { x: 0, y: CAR.comOffsetY, z: 0 },
        { x: (m / 12) * (bh * bh + bd * bd), y: (m / 12) * (bw * bw + bd * bd), z: (m / 12) * (bw * bw + bh * bh) },
        { x: 0, y: 0, z: 0, w: 1 },
        true,
      )

      controller = world.createVehicleController(chassis)

      for (const w of CAR.wheels) {
        controller.addWheel(
          { x: w.x, y: w.y, z: w.z }, // chassis-local connection point
          SUSPENSION_DIR, // suspension direction (down)
          AXLE_DIR, // axle direction (x)
          TUNING.suspensionRest,
          CAR.wheelRadius,
        )
      }

      for (let i = 0; i < CAR.wheels.length; i++) {
        controller.setWheelSuspensionStiffness(i, TUNING.suspensionStiffness)
        controller.setWheelMaxSuspensionTravel(i, TUNING.suspensionTravel)
        controller.setWheelSuspensionCompression(i, TUNING.suspensionDamp)
        controller.setWheelSuspensionRelaxation(i, TUNING.suspensionDamp)
        controller.setWheelFrictionSlip(i, CAR.wheels[i].front ? TUNING.gripFront : TUNING.gripRear)
        controller.setWheelSideFrictionStiffness(i, 1.8)
      }

      controllerRef.current = controller
    } catch (e) {
      console.error('[REDLINE] vehicle controller init failed:', e)
    }

    return () => {
      controllerRef.current = null
      try {
        if (controller) world.removeVehicleController(controller)
      } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world])

  return controllerRef
}
