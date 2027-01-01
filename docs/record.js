// This helper never uploads recordings. All media is acquired on explicit user actions.
const $ = (id) => document.getElementById(id)
let av, share, audio, levelFrame, recorder, timer, fileUrl, started, chunks
const devices = navigator.mediaDevices
const say = (text) => {
  $('status').textContent = text
}
const stamp = (seconds) =>
  [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
const endStream = (stream) => stream?.getTracks().forEach((t) => t.stop())

if (!devices?.getDisplayMedia || !devices?.getUserMedia || !window.MediaRecorder) {
  $('setupMedia').disabled = true
  say('Open this page in desktop Chrome or Edge over HTTPS. Screen recording is unavailable here.')
}
const handle = 'filesure-' + Math.random().toString(36).slice(2)
if (devices?.setCaptureHandleConfig && window.top === window.self) {
  devices.setCaptureHandleConfig({ handle, permittedOrigins: [location.origin] })
}
function cleanup() {
  cancelAnimationFrame(levelFrame)
  clearInterval(timer)
  endStream(av)
  endStream(share)
  if (audio?.state === 'running') audio.close()
  av = share = audio = null
  $('camera').srcObject = null
  $('bubble').hidden =
    $('strip').hidden =
    $('level').hidden =
    $('record').hidden =
    $('cancel').hidden =
      true
  $('setupMedia').hidden = $('setupMedia').disabled = false
  $('bubble').classList.remove('live')
}
$('setupMedia').onclick = async () => {
  $('setupMedia').disabled = true
  say('Waiting for camera and microphone…')
  try {
    av = await devices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 } },
      audio: { echoCancellation: true, noiseSuppression: true },
    })
    $('camera').srcObject = av
    $('bubble').hidden = false
    await $('camera').play()
    audio = new AudioContext()
    await audio.resume()
    const meter = audio.createAnalyser()
    audio.createMediaStreamSource(av).connect(meter)
    const samples = new Uint8Array(meter.fftSize)
    function update() {
      meter.getByteTimeDomainData(samples)
      $('level').value = Math.min(1, Math.max(...samples.map((n) => Math.abs(n - 128))) / 45)
      levelFrame = requestAnimationFrame(update)
    }
    update()
    $('setupMedia').hidden = true
    $('record').hidden = $('cancel').hidden = $('level').hidden = false
    say('Check the meter, then choose Record and share this tab.')
    av.getTracks().forEach(
      (t) =>
        (t.onended = () => {
          if (recorder?.state === 'recording') stop()
          else {
            cleanup()
            say('Camera or microphone disconnected. Please retry.')
          }
        }),
    )
  } catch {
    cleanup()
    say(
      'Camera or microphone unavailable. Check device permissions or close other camera apps, then retry.',
    )
  }
}
$('cancel').onclick = () => {
  cleanup()
  say('Devices off.')
}
$('move').onclick = () => $('bubble').classList.toggle('left')
$('record').onclick = async () => {
  $('record').disabled = true
  try {
    share = await devices.getDisplayMedia({
      preferCurrentTab: true,
      selfBrowserSurface: 'include',
      video: { displaySurface: 'browser', frameRate: { ideal: 24, max: 30 } },
      audio: false,
    })
    const video = share.getVideoTracks()[0]
    const surface = video.getSettings().displaySurface
    if (
      (surface && surface !== 'browser') ||
      (video.getCaptureHandle &&
        devices.setCaptureHandleConfig &&
        video.getCaptureHandle()?.handle !== handle)
    ) {
      endStream(share)
      say(
        'Please select this exact recording tab so your face and the demo appear together. No video was recorded.',
      )
      return
    }
    const stream = new MediaStream([video, ...av.getAudioTracks()])
    const type = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) =>
      MediaRecorder.isTypeSupported(t),
    )
    recorder = new MediaRecorder(stream, {
      ...(type ? { mimeType: type } : {}),
      videoBitsPerSecond: 2600000,
    })
    chunks = []
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    recorder.onstop = finish
    video.onended = stop
    $('setup').hidden = $('overlay').hidden = true
    $('strip').hidden = false
    $('bubble').classList.add('live')
    $('timer').textContent = '00:00'
    started = Date.now()
    recorder.start(1000)
    timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - started) / 1000)
      $('timer').textContent = stamp(seconds)
      if (seconds >= 590) stop()
    }, 250)
  } catch {
    endStream(share)
    $('overlay').hidden = $('setup').hidden = false
    $('strip').hidden = true
    say('Sharing did not start. Click Record and select This Tab, or turn off the camera and retry.')
  } finally {
    $('record').disabled = false
  }
}
function stop() {
  if (recorder?.state === 'recording') recorder.stop()
}
$('stop').onclick = stop
function finish() {
  const type = recorder.mimeType || chunks[0]?.type || 'video/webm'
  const blob = new Blob(chunks, { type })
  chunks = []
  cleanup()
  $('overlay').hidden = false
  if (!blob.size) {
    $('setup').hidden = false
    say('No video was captured. Try recording again.')
    return
  }
  if (fileUrl) URL.revokeObjectURL(fileUrl)
  fileUrl = URL.createObjectURL(blob)
  $('playback').src = $('save').href = fileUrl
  $('save').download = 'FileSure-walkthrough.' + (type.includes('mp4') ? 'mp4' : 'webm')
  $('result').textContent =
    stamp(Math.round((Date.now() - started) / 1000)) +
    ' · ' +
    (blob.size / 1e6).toFixed(1) +
    ' MB · Saved only when you click Save video.'
  $('finish').hidden = false
}
$('again').onclick = () => {
  $('playback').pause()
  $('finish').hidden = true
  $('setup').hidden = false
  say('Ready for another take. Save any earlier take before finishing a new recording.')
  document.querySelector('iframe').src = './'
}
window.addEventListener('beforeunload', (e) => {
  if (recorder?.state === 'recording' || fileUrl) {
    e.preventDefault()
    e.returnValue = true
  }
})
$('save').onclick = () => {
  if (fileUrl) {
    $('result').textContent = 'Download requested. Check your Downloads folder before closing.'
  }
}
window.addEventListener('pagehide', cleanup)
