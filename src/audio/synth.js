// 内置合成音轨:圣咏风 ambient pad(WebAudio 生成)
// 进入 Visualize 且音频捕获失败(无任何源)时启动;捕获成功或退出时停止。
// 音色:纯五度堆叠的 detuned oscillator + 慢 LFO + 低通滤波 + 简易混响,音量柔和。
// 模块级单例(避免重复创建 AudioContext)。

let pad = null

// 简易混响 impulse(指数衰减噪声)
function createImpulse(ctx, seconds = 2.2, decay = 2.5) {
  const rate = ctx.sampleRate
  const len = Math.floor(rate * seconds)
  const buffer = ctx.createBuffer(2, len, rate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay)
    }
  }
  return buffer
}

export function startAmbientPad() {
  if (pad) return // 已启动
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const master = ctx.createGain()
    master.gain.value = 0.06 // 柔和音量
    master.connect(ctx.destination)

    // 简易混响
    const convolver = ctx.createConvolver()
    convolver.buffer = createImpulse(ctx)
    const wet = ctx.createGain()
    wet.gain.value = 0.5
    convolver.connect(wet)
    wet.connect(master)

    // 低通滤波(柔和暗淡)
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 700
    filter.Q.value = 0.6
    filter.connect(master)
    filter.connect(convolver)

    // 三个 detuned 振荡器:纯五度堆叠(A3 + E4 + B4),圣咏泛音感
    const freqs = [220.0, 329.63, 493.88]
    const oscillators = freqs.map((f, i) => {
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = f
      // 轻微失谐,产生温暖的合唱感
      osc.detune.value = (i - 1) * 4
      // 每振荡器独立增益(慢起音)
      const g = ctx.createGain()
      g.gain.value = 0.3
      osc.connect(g)
      g.connect(filter)
      return osc
    })

    // 慢 LFO:整体音量呼吸(圣咏起伏)
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.08
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 0.5
    lfo.connect(lfoGain)
    lfoGain.connect(master.gain)

    // 慢起音
    master.gain.setValueAtTime(0, ctx.currentTime)
    master.gain.linearRampToValueAtTime(0.06, ctx.currentTime + 2.5)

    oscillators.forEach((o) => o.start())
    lfo.start()

    pad = { ctx, master, oscillators, lfo }
  } catch (e) {
    console.warn('Ambient pad failed to start:', e)
    pad = null
  }
}

export function stopAmbientPad() {
  if (!pad) return
  try {
    const { ctx, master, oscillators, lfo } = pad
    // 快速淡出
    const t = ctx.currentTime
    master.gain.cancelScheduledValues(t)
    master.gain.setValueAtTime(master.gain.value, t)
    master.gain.linearRampToValueAtTime(0, t + 0.4)
    setTimeout(() => {
      try {
        oscillators.forEach((o) => o.stop())
        lfo.stop()
        ctx.close().catch(() => {})
      } catch (e) { /* ignore */ }
    }, 450)
  } catch (e) {
    console.warn('Ambient pad stop error:', e)
  }
  pad = null
}
