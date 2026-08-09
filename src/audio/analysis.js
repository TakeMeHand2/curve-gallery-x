// 音频分析：频段能量 + 节拍检测 + 每帧 level 计算
import { AUDIO } from '../config.js'

export function detectBeat(state, bass, time) {
  const a = state.audio
  // Push new bass value into history
  a.bassHistory.push(bass)
  a.bassHistory.shift()

  // Compute average and variance of recent bass energy
  const avg = a.bassHistory.reduce((acc, b) => acc + b, 0) / a.bassHistory.length
  const variance = a.bassHistory.reduce((sum, v) => sum + (v - avg) ** 2, 0) / a.bassHistory.length
  const std = Math.sqrt(variance)

  // Dynamic threshold: current bass must exceed recent average + sensitivity * std
  const threshold = avg + 0.8 * std + 0.08
  const now = performance.now()

  if (bass > threshold && bass > 0.18 && now - a.lastBeatTime > AUDIO.BEAT_COOLDOWN_MS) {
    a.beatPulse = 1
    a.lastBeatTime = now
  }

  // Decay the beat pulse smoothly
  a.beatPulse *= 0.82
  if (a.beatPulse < 0.001) a.beatPulse = 0
}

export function getAudioLevels(state, time = 0) {
  const a = state.audio
  if (a.analyser && a.frequencyData) {
    a.analyser.getByteFrequencyData(a.frequencyData)

    const len = a.frequencyData.length
    const bassEnd = Math.floor(len * 0.12)
    const midEnd = Math.floor(len * 0.5)

    let bass = 0, mid = 0, treble = 0
    for (let i = 0; i < bassEnd; i++) bass += a.frequencyData[i]
    for (let i = bassEnd; i < midEnd; i++) mid += a.frequencyData[i]
    for (let i = midEnd; i < len; i++) treble += a.frequencyData[i]

    bass = bassEnd ? bass / bassEnd / 255 : 0
    mid = midEnd - bassEnd ? mid / (midEnd - bassEnd) / 255 : 0
    treble = len - midEnd ? treble / (len - midEnd) / 255 : 0
    const overall = (bass * 2 + mid + treble) / 4

    detectBeat(state, bass, time)

    const result = { bass, mid, treble, overall, beat: a.beatPulse, source: a.stream ? 'capture' : 'idle' }
    return result
  }

  // Idle animation when no audio source is available
  const bass = (Math.sin(time * 2.3) * 0.5 + 0.5) * 0.35
  const mid = (Math.sin(time * 3.7 + 1) * 0.5 + 0.5) * 0.35
  const treble = (Math.sin(time * 5.1 + 2) * 0.5 + 0.5) * 0.35
  const overall = (bass + mid + treble) / 3

  detectBeat(state, bass, time)

  return { bass, mid, treble, overall, beat: a.beatPulse, source: 'idle' }
}
