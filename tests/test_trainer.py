import unittest
from unittest.mock import patch

import numpy as np

from trainer.movement import joint_angle, new_counter
from trainer.session import run


class MovementTests(unittest.TestCase):
    def test_both_sides(self):
        for direction in (1, -1):
            self.assertAlmostEqual(joint_angle((0, 1), (0, 0), (direction, 0)), 90)

    def test_degenerate_joint(self):
        self.assertIsNone(joint_angle((1, 1), (1, 1), (1, 3)))

    def test_incomplete_start(self):
        counter = new_counter("upper")
        for angle in (60, 90, 160):
            counter.update(angle)
        self.assertEqual(counter.reps, 0)

    def test_two_curls_with_holds(self):
        counter = new_counter("upper")
        for angle in (170, 60, 60, 155, 160, 65, 175):
            counter.update(angle)
        self.assertEqual(counter.reps, 2)

    def test_partial_bend(self):
        counter = new_counter("lower")
        for angle in (180, 173, 177):
            counter.update(angle)
        self.assertEqual(counter.reps, 0)

    def test_tracking_loss(self):
        counter = new_counter("lower")
        for angle in (179, 165, 179, 165, None, 179):
            counter.update(angle)
        self.assertEqual(counter.reps, 1)

    def test_progress(self):
        counter = new_counter("upper")
        self.assertEqual([counter.update(a) for a in (180, 110, 50)], [0, 50, 100])


class SessionTests(unittest.TestCase):
    @patch("trainer.session.cv.VideoCapture")
    def test_failed_open_releases_camera(self, capture):
        capture.return_value.isOpened.return_value = False
        with self.assertRaises(RuntimeError):
            run("upper", 0, True)
        capture.return_value.release.assert_called_once()

    @patch("trainer.session.mp.solutions.pose.Pose")
    @patch("trainer.session.cv.VideoCapture")
    def test_missing_pose_and_eof(self, capture, pose):
        capture.return_value.read.side_effect = [
            (True, np.zeros((360, 640, 3), dtype=np.uint8)), (False, None)]
        pose.return_value.__enter__.return_value.process.return_value.pose_landmarks = None
        self.assertEqual(run("lower", "example.mp4", True), 0)
        capture.return_value.release.assert_called_once()
        pose.return_value.__exit__.assert_called_once()


if __name__ == "__main__":
    unittest.main()
