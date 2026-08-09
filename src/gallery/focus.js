// 聚焦相关：缩放因子与当前最聚焦平面
import { CAMERA } from '../config.js'

export function computeFocusScale(distance, maxDistance, maxScale) {
  const f = 1 - distance / maxDistance
  return 1 + f ** 3 * (maxScale - 1)
}

export function getMostFocusedPlane(state) {
  let best = null
  let bestScore = -Infinity
  for (const plane of state.planes) {
    const dist = plane.position.distanceToSquared(state.camera.position)
    const score = plane.scale.x / (1 + dist * 0.02)
    if (score > bestScore) {
      bestScore = score
      best = plane
    }
  }
  return best
}
