import { useEffect, useRef, useState } from 'react'

/** The live back camera, for the Snap card's viewfinder. The camera is switched off when the card closes. */
export function Camera() {
  const video = useRef<HTMLVideoElement>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let stream: MediaStream | null = null
    let closed = false
    if (!navigator.mediaDevices?.getUserMedia) {
      // Browsers only allow the camera on https pages and on this computer.
      setProblem('The camera only works on a secure (https) page.')
      return
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((live) => {
        if (closed) return live.getTracks().forEach((track) => track.stop())
        stream = live
        if (video.current) video.current.srcObject = live
      })
      .catch((error) => {
        const denied = error instanceof DOMException && error.name === 'NotAllowedError'
        setProblem(denied ? 'Camera access is blocked. Allow it in your browser.' : 'No camera was found.')
      })
    return () => {
      closed = true
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  // The design sizes a video to fill the viewfinder.
  if (problem) return <p className="bk-camera-problem">{problem}</p>
  return <video ref={video} autoPlay playsInline muted />
}
