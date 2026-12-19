"""Export MediaPipe measurements for frame-synchronized browser playback."""
import json
from pathlib import Path

import cv2
import mediapipe as mp


ROOT = Path(__file__).resolve().parents[1]


def analyze(clip):
    video = cv2.VideoCapture(str(ROOT / 'videos' / f'{clip}g.mp4'))
    fps = video.get(cv2.CAP_PROP_FPS)
    frames = []
    with mp.solutions.pose.Pose() as pose:
        while True:
            ok, frame = video.read()
            if not ok:
                break
            h, w = frame.shape[:2]
            scale = min(960 / w, 640 / h)
            frame = cv2.resize(frame, (round(w * scale), round(h * scale)))
            result = pose.process(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
            pts = {}
            if result.pose_landmarks:
                for i in (11,12,13,14,15,16,23,24,25,26,27,28):
                    p = result.pose_landmarks.landmark[i]
                    if p.visibility >= .5:
                        pts[i] = [round(p.x * w, 1), round(p.y * h, 1)]
            frames.append(pts)
    video.release()
    assert frames
    output = dict(width=w, height=h, fps=fps, frames=frames)
    (ROOT / 'web' / f'{clip}.json').write_text(json.dumps(output, separators=(',', ':')))


if __name__ == '__main__':
    import sys
    for clip in sys.argv[1:]:
        analyze(clip)
