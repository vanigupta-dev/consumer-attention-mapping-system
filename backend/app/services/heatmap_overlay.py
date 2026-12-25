import cv2
import numpy as np


class LiveHeatmapOverlay:
    """
    In-memory fading spatial heatmap accumulator.
    Tracks the bottom-center (foot point) of each detected person so the
    heatmap aligns accurately with the floor/shelf plane on angled CCTV.
    """

    def __init__(self, decay: float = 0.985, radius: int = 28, alpha: float = 0.35):
        self.decay = decay
        self.radius = radius
        self.alpha = alpha
        self.accumulator: np.ndarray | None = None

    def _ensure_canvas(self, height: int, width: int):
        if self.accumulator is None or self.accumulator.shape[:2] != (height, width):
            self.accumulator = np.zeros((height, width), dtype=np.float32)

    def update_and_render(
        self, frame: np.ndarray, bboxes: list[tuple[int, int, int, int]]
    ) -> np.ndarray:
        """
        frame: BGR image from OpenCV
        bboxes: list of (x1, y1, x2, y2) bounding boxes for tracked shoppers
        """
        h, w = frame.shape[:2]
        self._ensure_canvas(h, w)
        assert self.accumulator is not None
        # Fade previous traffic smoothly so recent dwell hotspots stand out
        self.accumulator *= self.decay

        for (x1, y1, x2, y2) in bboxes:
            cx = int(np.clip((x1 + x2) / 2, 0, w - 1))
            fy = int(np.clip(y2, 0, h - 1))  # bottom-center = foot position
            cv2.circle(self.accumulator, (cx, fy), self.radius, 1.0, thickness=-1)

        # Soften blobs into a smooth thermal gradient
        blurred = cv2.GaussianBlur(self.accumulator, (0, 0), sigmaX=18, sigmaY=18)
        max_val = float(blurred.max())

        if max_val < 0.05:
            return frame

        normalized = np.clip((blurred / max_val) * 255.0, 0, 255).astype(np.uint8)
        colored = cv2.applyColorMap(normalized, cv2.COLORMAP_JET)

        # Only blend where heat is actually present (keeps empty background crisp)
        mask = normalized > 20
        blended = frame.copy()
        blended[mask] = cv2.addWeighted(
            frame[mask], 1.0 - self.alpha,
            colored[mask], self.alpha,
            0,
        )
        return blended