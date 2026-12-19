"""Count complete movement cycles using a joint's internal angle."""
from dataclasses import dataclass
from math import atan2, degrees


def joint_angle(a, b, c):
    """Return degrees at b, independent of which side faces the camera."""
    if a == b or c == b:
        return None
    first = atan2(a[1] - b[1], a[0] - b[0])
    last = atan2(c[1] - b[1], c[0] - b[0])
    return abs((degrees(last - first) + 180) % 360 - 180)


@dataclass
class Counter:
    bent: float
    extended: float
    reps: int = 0
    phase: str = "Ready"

    def update(self, angle):
        if angle is None:
            self.phase = "Ready"
            return None
        if angle >= self.extended:
            if self.phase == "Return":
                self.reps += 1
            self.phase = "Bend"
        elif angle <= self.bent and self.phase == "Bend":
            self.phase = "Return"
        progress = (self.extended - angle) / (self.extended - self.bent)
        return round(100 * max(0, min(progress, 1)))


def new_counter(mode):
    # The original curl range of 210–290 degrees maps to 150–70 internally.
    return Counter(70, 150) if mode == "upper" else Counter(169, 176)
