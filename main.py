"""Launch AI Trainer from the menu or a command line."""
import argparse
from pathlib import Path

from trainer.session import DEMO, run


def main():
    parser = argparse.ArgumentParser(description="Count curls or lower-body movements.")
    parser.add_argument("mode", nargs="?", choices=("upper", "lower"))
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--video", type=Path)
    source.add_argument("--camera", type=int)
    parser.add_argument("--headless", action="store_true", help="Process a video without a window")
    args = parser.parse_args()
    mode = args.mode
    while not mode:
        answer = input("Choose [u] upper body or [l] lower body: ").strip().lower()
        mode = {"u": "upper", "l": "lower"}.get(answer)
    capture = args.camera
    if capture is None:
        capture = str(args.video) if args.video else (0 if mode == "upper" else str(DEMO))
    if args.headless and isinstance(capture, int):
        parser.error("--headless requires a video")
    try:
        run(mode, capture, args.headless)
    except RuntimeError as error:
        parser.exit(1, f"AI Trainer: {error}\n")


if __name__ == "__main__":
    main()
