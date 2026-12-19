# AI Trainer

A Python exercise tracker that counts arm curls and lower-body movements from a webcam or a video. OpenCV displays the tracked joints, movement progress, frame rate and completed repetitions. MediaPipe Pose estimates landmarks locally.

## Try the included video

Use Python 3.11 or 3.12. The pinned MediaPipe release provides the legacy Pose API used here. In Terminal, from the project root on macOS or Linux, run the following commands. Substitute `python3.11` if needed.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python main.py lower
```

The demo reads `videos/5g.mp4` and closes at the end of the clip. To choose a mode interactively, run `python main.py`.

| Input | Command |
| --- | --- |
| Arm curls with the default webcam | `python main.py upper` |
| Lower body with a webcam | `python main.py lower --camera 0` |
| Arm tracking on a saved video | `python main.py upper --video videos/1g.mp4` |
| Process the demo without a display | `python main.py lower --headless` |

For live tracking, allow camera access for the app launching Python. Use `--camera 1` if the intended camera is the second device.

## Controls

With the video window active, press **L** or **R** to select a side, **S** to reset, or **D**, **Q** or **Esc** to exit. The right side is selected by default. Changing sides cancels an incomplete movement and keeps completed reps.

## How counting works

The tracker measures a two-dimensional angle at the elbow (shoulder, elbow, wrist) or knee (hip, knee, ankle). It counts one repetition after extension, bending and a return to extension. Holding a pose does not add reps. A missing or low-visibility joint cancels the current partial rep.

| Mode | Extended | Bent |
| --- | ---: | ---: |
| Arm curl | ≥ 150° | ≤ 70° |
| Lower-body demo | ≥ 176° | ≤ 169° |

These thresholds are examples. The narrow knee range is tuned to the projected movement in the bundled clip. Camera angle, clothing and occlusion affect the result. The percentage represents progress through this range, not an assessment of exercise form. Adjust the thresholds in `trainer/movement.py` for other recordings.

## Verification

```bash
python -m unittest discover -s tests -v
python main.py lower --headless
```

The tests cover joint geometry, partial and repeated movements, lost tracking, progress limits, capture errors, end of video and resource cleanup. Headless mode prints the number of frames read, frames tracked and reps detected. Output can vary by platform and pose estimation results.

## Project layout

- `main.py` handles the menu and command-line options.
- `trainer/session.py` manages capture, pose detection, drawing and keyboard input.
- `trainer/movement.py` calculates angles and tracks repetition phases.
- `videos/` contains the five original MP4 files.
- `tests/` contains the automated checks.
