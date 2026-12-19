"""Common capture, landmark rendering and keyboard controls for both modes."""
from pathlib import Path
from time import monotonic

import cv2 as cv
import mediapipe as mp

from .movement import joint_angle, new_counter

DEMO = Path(__file__).resolve().parents[1] / "videos" / "5g.mp4"
JOINTS = {
    "upper": {"left": (11, 13, 15), "right": (12, 14, 16)},
    "lower": {"left": (23, 25, 27), "right": (24, 26, 28)},
}
WINDOW = "AI Trainer"
TEAL = (182, 226, 66)
WHITE = (248, 245, 240)


def measure(frame, pose, indices, color):
    if not pose:
        return None
    points = [pose.landmark[i] for i in indices]
    if any(p.visibility < 0.5 for p in points):
        return None
    h, w = frame.shape[:2]
    coords = [(p.x * w, p.y * h) for p in points]
    angle = joint_angle(*coords)
    if angle is None:
        return None
    a, b, c = [(round(x), round(y)) for x, y in coords]
    for end in (a, c):
        cv.line(frame, b, end, color, 3, cv.LINE_AA)
    for point in (a, b, c):
        cv.circle(frame, point, 5, WHITE, -1, cv.LINE_AA)
    cv.putText(frame, str(round(angle)), (b[0]+8, b[1]-8),
               cv.FONT_HERSHEY_SIMPLEX, 0.55, WHITE, 2, cv.LINE_AA)
    return angle


def panel(frame, mode, side, counter, progress, fps):
    h, w = frame.shape[:2]
    image = cv.copyMakeBorder(frame, 0, 0, 0, 230, cv.BORDER_CONSTANT,
                              value=(39, 26, 17))

    def label(y, text, size=0.55, color=WHITE):
        cv.putText(image, text, (w+16, y), cv.FONT_HERSHEY_SIMPLEX,
                   size, color, 1, cv.LINE_AA)

    label(32, f"{mode.upper()}  /  {side.upper()}", color=TEAL)
    label(88, f"{counter.reps} reps", 1.1)
    label(126, counter.phase if progress is not None else "Tracking paused")
    cv.rectangle(image, (w+16, 144), (w+214, 151), (82, 65, 52), -1)
    if progress:
        cv.rectangle(image, (w+16, 144), (w+16+round(1.98*progress), 151), TEAL, -1)
    label(179, f"Bend {progress}%" if progress is not None else "Joint out of view")
    label(h-85, f"{fps:.0f} FPS", 0.45)
    label(h-57, "L / R   Switch side", 0.48)
    label(h-28, "S   Reset    D   Exit", 0.48)
    return image


def run(mode, source, headless=False):
    side = "right"
    counter = new_counter(mode)
    cap = cv.VideoCapture(source)
    frames = tracked = 0
    last = monotonic()
    try:
        if not cap.isOpened():
            raise RuntimeError(f"Cannot open {source!r}. Check camera access or video path.")
        with mp.solutions.pose.Pose() as detector:
            while True:
                ok, frame = cap.read()
                if not ok or frame is None:
                    if not frames or isinstance(source, int):
                        raise RuntimeError("No frame received. Check the video or camera.")
                    break
                frames += 1
                h, w = frame.shape[:2]
                scale = min(960 / w, 640 / h)
                frame = cv.resize(frame, (max(1, round(w*scale)), max(1, round(h*scale))))
                pose = detector.process(cv.cvtColor(frame, cv.COLOR_BGR2RGB)).pose_landmarks
                angle = measure(frame, pose, JOINTS[mode][side], TEAL)
                if mode == "lower":
                    other = "right" if side == "left" else "left"
                    measure(frame, pose, JOINTS[mode][other], (193, 146, 102))
                tracked += int(angle is not None)
                progress = counter.update(angle)
                now = monotonic()
                view = panel(frame, mode, side, counter, progress, 1/max(now-last, 1e-6))
                last = now
                if headless:
                    continue
                cv.imshow(WINDOW, view)
                key = cv.waitKey(10) & 255
                if key in (27, ord("d"), ord("q")) or cv.getWindowProperty(WINDOW, cv.WND_PROP_VISIBLE) < 1:
                    break
                if key == ord("s"):
                    counter = new_counter(mode)
                elif key in (ord("l"), ord("r")):
                    selected = "left" if key == ord("l") else "right"
                    if selected != side:
                        side = selected
                        counter.update(None)
    finally:
        cap.release()
        if not headless:
            cv.destroyAllWindows()
    print(f"Frames: {frames} | Tracked: {tracked} | Reps: {counter.reps}")
    return counter.reps
