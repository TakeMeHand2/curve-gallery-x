// 音频捕获：屏幕音频（优先）→ 麦克风（降级）
import { AUDIO } from '../config.js'

export async function initAudio(state) {
  const a = state.audio
  if (a.initialized) return
  a.initialized = true

  a.context = new (window.AudioContext || window.webkitAudioContext)()

  const startAnalyser = (stream) => {
    if (!a.context) return
    const source = a.context.createMediaStreamSource(stream)
    a.analyser = a.context.createAnalyser()
    a.analyser.fftSize = AUDIO.FFT_SIZE
    a.analyser.smoothingTimeConstant = 0.85
    source.connect(a.analyser)
    a.frequencyData = new Uint8Array(a.analyser.frequencyBinCount)
  }

  const withTimeout = (promise, ms) => {
    return Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('Audio capture timed out')), ms))
    ])
  }

  try {
    a.stream = await withTimeout(
      navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }),
      8000
    )
    startAnalyser(a.stream)
    a.sourceType = 'screen'   // 屏幕音频源(外部设备播放音乐检测仅此源启用)
  } catch (e) {
    console.warn('Screen audio capture failed, falling back to microphone:', e)
    try {
      a.stream = await withTimeout(
        navigator.mediaDevices.getUserMedia({ audio: true }),
        5000
      )
      startAnalyser(a.stream)
      a.sourceType = 'mic'    // 麦克风源:捕获环境/回声,不判定为外部音乐
    } catch (e2) {
      console.warn('Microphone access failed, using idle animation:', e2)
      a.sourceType = null
    }
  }

  if (a.context && a.context.state === 'suspended') {
    await a.context.resume().catch(() => {})
  }

  // If audio was stopped while capture was pending, clean up any stray stream
  if (!a.context && a.stream) {
    a.stream.getTracks().forEach(track => track.stop())
    a.stream = null
  }
}

export function stopAudio(state) {
  const a = state.audio
  if (a.stream) {
    a.stream.getTracks().forEach(track => track.stop())
    a.stream = null
  }
  a.sourceType = null
  if (a.context) {
    a.context.close().catch(() => {})
    a.context = null
    a.analyser = null
    a.frequencyData = null
  }
  a.initialized = false
}
