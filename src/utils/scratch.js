// 每帧共享的 scratch 对象池
// 消除动画循环中的短生命周期分配（new THREE.Vector3 / Color），降低 GC 压力。

import * as THREE from 'three'

export function createScratch() {
  return {
    v3a: new THREE.Vector3(),
    v3b: new THREE.Vector3(),
    backingOffset: new THREE.Vector3(0, 0, -0.08),
    orbitPos: new THREE.Vector3(),
    // 供频谱条逐柱复用的颜色临时缓冲（与 new THREE.Color(r,g,b) 语义一致）
    color: new THREE.Color(),
  }
}
