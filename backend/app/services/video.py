import os
# Suppress noisy FFmpeg MJPEG decoder warnings (e.g. "overread N")
os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "loglevel;quiet"

import cv2
import time
import uuid
import threading
import numpy as np
from typing import Dict, Any, Tuple, Optional
from datetime import datetime, timezone
from ultralytics import YOLO
from app.core.db import SessionLocal
from app.models.analytics import ShopperDwellLog
import mediapipe as mp
from mediapipe.tasks.python import BaseOptions
from app.services.heatmap_overlay import LiveHeatmapOverlay
from mediapipe.tasks.python.vision import FaceLandmarker, FaceLandmarkerOptions, RunningMode


SPATIAL_PARAMS_DB: Dict[Any, Dict[str, Any]] = {
    # --- Local Stock Media Profiles ---
    101: {
        "zone_id": 101,
        "store_name": "Tech World",
        "department": "Electronics",
        "zone_name": "Premium Displays",
        "zone_bbox_pct": (0.05, 0.05, 0.90, 0.90),
        "camera_type": "pre_recorded"
    },
    102: {
        "zone_id": 102,
        "store_name": "Fresh Market",
        "department": "Grocery",
        "zone_name": "Produce & Dwell Shelf",
        "zone_bbox_pct": (0.05, 0.05, 0.90, 0.90),
        "camera_type": "pre_recorded"
    },
    103: {
        "zone_id": 103,
        "store_name": "Style Hub",
        "department": "Apparel",
        "zone_name": "Checkout & Fitting Racks",
        "zone_bbox_pct": (0.05, 0.05, 0.90, 0.90),
        "camera_type": "pre_recorded"
    },
    # --- Live Hardware Profiles ---
    201: {
        "zone_id": 201,
        "store_name": "Live Kiosk",
        "department": "Front Desk / Entrance",
        "zone_name": "Webcam Interactive Display",
        "zone_bbox_pct": (0.10, 0.10, 0.90, 0.90),
        "camera_type": "live_hardware"
    },
    301: {
        "zone_id": 301,
        "store_name": "Flagship Store",
        "department": "Overhead CCTV",
        "zone_name": "Main Aisle Traffic Stream",
        "zone_bbox_pct": (0.05, 0.05, 0.90, 0.90),
        "camera_type": "live_rtsp"
    }
}

SOURCE_TO_ZONE_ID = {
    "electronics": 101,
    "grocery": 102,
    "apparel": 103,
    "0": 201,
    "webcam": 201,
    "rtsp": 301
}

MODEL_POINTS_3D = np.array([
    (0.0, 0.0, 0.0),
    (0.0, -330.0, -65.0),
    (-225.0, 170.0, -135.0),
    (225.0, 170.0, -135.0),
    (-150.0, -150.0, -125.0),
    (150.0, -150.0, -125.0)
], dtype=np.float64)

MODEL_PATH = os.path.join(os.path.dirname(__file__), "face_landmarker.task")

GRACE_PERIOD_SEC = 2.0        # Wait before closing a session when person leaves zone
REENTRY_COOLDOWN_SEC = 5.0    # Merge window if same track_id re-enters quickly
MIN_DWELL_SEC = 1.5           # Minimum dwell to save to DB
MIN_FACE_RATIO = 0.10         # At least 10% frames must have a face for gaze to be measurable
YAW_THRESHOLD_DEG = 20.0      # Facing camera threshold


def calculate_engagement_score(dwell_sec: float, gaze_sec: float, gaze_measurable: bool) -> float:
    """
    Computes engagement score between 0.0 and 1.0.
    - If gaze is measurable: 50% dwell (10s = full) + 50% gaze ratio.
    - If gaze is NOT measurable (e.g. overhead CCTV): falls back to dwell score
      so missing faces don't unfairly penalize the zone score.
    """
    if dwell_sec <= 0:
        return 0.0

    dwell_score = min(dwell_sec / 10.0, 1.0)
    if not gaze_measurable:
        return round(dwell_score, 2)

    gaze_ratio = min(gaze_sec / dwell_sec, 1.0)
    score = (0.5 * dwell_score) + (0.5 * gaze_ratio)
    return round(score, 2)


def resolve_bbox(zone_config: Dict, frame_w: int, frame_h: int) -> Tuple[int, int, int, int]:
    x1p, y1p, x2p, y2p = zone_config["zone_bbox_pct"]
    return (
        int(x1p * frame_w),
        int(y1p * frame_h),
        int(x2p * frame_w),
        int(y2p * frame_h),
    )


def get_camera_matrix(img_w: int, img_h: int) -> Tuple[np.ndarray, np.ndarray]:
    focal_length = img_w
    center = (img_w / 2, img_h / 2)
    camera_matrix = np.array([
        [focal_length, 0, center[0]],
        [0, focal_length, center[1]],
        [0, 0, 1]
    ], dtype=np.float64)
    dist_coeffs = np.zeros((4, 1), dtype=np.float64)
    return camera_matrix, dist_coeffs


def estimate_head_pose(face_landmarks, image_width: int, image_height: int) -> Tuple[Optional[float], Optional[float]]:
    if not face_landmarks or len(face_landmarks) < 468:
        return None, None

    landmark_indices = [1, 152, 33, 263, 61, 291]
    image_points = []
    for idx in landmark_indices:
        lm = face_landmarks[idx]
        image_points.append([int(lm.x * image_width), int(lm.y * image_height)])

    image_points = np.array(image_points, dtype=np.float64)
    if len(image_points) < 6:
        return None, None

    camera_matrix, dist_coeffs = get_camera_matrix(image_width, image_height)
    success, rotation_vector, translation_vector = cv2.solvePnP(
        MODEL_POINTS_3D, image_points, camera_matrix, dist_coeffs,
        flags=cv2.SOLVEPNP_ITERATIVE
    )
    if not success:
        return None, None

    rotation_matrix, _ = cv2.Rodrigues(rotation_vector)
    proj_matrix = np.hstack((rotation_matrix, translation_vector))
    _, _, _, _, _, _, euler_angles = cv2.decomposeProjectionMatrix(proj_matrix)
    return float(euler_angles[0][0]), float(euler_angles[1][0])


def is_inside_bbox(point: Tuple[int, int], bbox: Tuple[int, int, int, int]) -> bool:
    x, y = point
    x1, y1, x2, y2 = bbox
    return x1 <= x <= x2 and y1 <= y <= y2


def determine_source_mode(source: Any) -> str:
    if isinstance(source, int):
        return "webcam"
    if isinstance(source, str) and source.lower().startswith(("rtsp://", "http://", "https://")):
        return "rtsp"
    return "local_video"


class ThreadedVideoIngest:

    def __init__(
        self,
        source: Any = 0,
        fallback_source: Optional[str] = None,
        zone_id: Optional[int] = None,
        max_consecutive_failures: int = 15
    ):
        self.original_source = self._normalize(source)
        self.fallback_source = fallback_source
        self.max_consecutive_failures = max_consecutive_failures

        self.source = self.original_source
        self.is_fallback_active = False
        self.is_live_source = self._looks_like_live_source(self.original_source)
        self.source_mode = determine_source_mode(self.original_source)
        self.heatmap_overlay = LiveHeatmapOverlay(decay=0.985, radius=28, alpha=0.35)

        if zone_id is not None and zone_id in SPATIAL_PARAMS_DB:
            self.active_zone_id = zone_id
        else:
            source_str = str(self.original_source).lower()
            self.active_zone_id = SOURCE_TO_ZONE_ID.get(source_str, 102)

        self.zone_config = SPATIAL_PARAMS_DB.get(
            self.active_zone_id, SPATIAL_PARAMS_DB[102]
        )

        self.capture: Optional[cv2.VideoCapture] = None
        self.model: Optional[YOLO] = None
        self.face_landmarker: Optional[Any] = None

        self._running = False
        self._thread: Optional[threading.Thread] = None
        self._lock = threading.Lock()

        self.frame_count = 0
        self.latest_jpeg: Optional[bytes] = None
        self.latest_metadata: Dict[str, Any] = {}
        self.active_tracks: Dict[int, Dict[str, Any]] = {}
        # Tracks recently closed sessions: track_id -> (closed_ts, data_dict)
        self.recently_closed: Dict[int, Tuple[float, Dict[str, Any]]] = {}

    @staticmethod
    def _normalize(source: Any) -> Any:
        if isinstance(source, str) and source.isdigit():
            return int(source)
        return source

    @staticmethod
    def _looks_like_live_source(source: Any) -> bool:
        if isinstance(source, int):
            return True
        if isinstance(source, str) and source.lower().startswith(
            ("rtsp://", "http://", "https://")
        ):
            return True
        return False

    def _open_capture(self, source: Any) -> bool:
        if self.capture is not None:
            self.capture.release()
        self.capture = cv2.VideoCapture(source)
        return self.capture.isOpened()

    def _fail_over_to_fallback(self) -> bool:
        if not self.fallback_source or self.is_fallback_active:
            return False
        print(f"[VideoIngest] Attempting fallback: {self.fallback_source}")
        if self._open_capture(self.fallback_source):
            self.is_fallback_active = True
            self.source = self.fallback_source
            self.source_mode = "local_video"
            print(f"[VideoIngest] Fallback ACTIVE: {self.fallback_source}")
            return True
        return False

    def _detect_person_gaze(
        self, frame: np.ndarray, bbox: Tuple[int, int, int, int]
    ) -> Tuple[bool, bool, Optional[float], Optional[float]]:
        """
        Runs MediaPipe FaceLandmarker strictly on THIS person's upper-body/head crop.
        Returns: (face_detected, is_gazing, pitch_deg, yaw_deg)
        """
        if self.face_landmarker is None:
            return False, False, None, None

        h, w = frame.shape[:2]
        x1, y1, x2, y2 = bbox
        # Upper 55% of person box typically contains head & shoulders
        crop_y2 = y1 + int((y2 - y1) * 0.55)
        cx1, cy1 = max(0, x1), max(0, y1)
        cx2, cy2 = min(w, x2), min(h, crop_y2)

        if (cx2 - cx1) < 40 or (cy2 - cy1) < 40:
            return False, False, None, None

        crop_rgb = cv2.cvtColor(frame[cy1:cy2, cx1:cx2], cv2.COLOR_BGR2RGB)
        crop_h, crop_w = crop_rgb.shape[:2]

        try:
            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=crop_rgb)
            detection_result = self.face_landmarker.detect(mp_image)
            if not detection_result.face_landmarks:
                return False, False, None, None

            face_landmarks = detection_result.face_landmarks[0]
            pitch, yaw = estimate_head_pose(face_landmarks, crop_w, crop_h)
            if yaw is None:
                return True, False, pitch, None

            is_gazing = abs(yaw) < YAW_THRESHOLD_DEG
            return True, is_gazing, pitch, yaw
        except Exception as e:
            print(f"[VideoIngest] MediaPipe crop error: {e}")
            return False, False, None, None

    def start_processing(self):
        self._running = True
        self._thread = threading.Thread(target=self._run_loop, daemon=True)
        self._thread.start()
        return self

    def _run_loop(self):
        print("[VideoIngest] Loading YOLO model...")
        self.model = YOLO("yolov8n.pt")

        if os.path.exists(MODEL_PATH):
            base_options = BaseOptions(model_asset_path=MODEL_PATH)
            # IMAGE mode with num_faces=1 is required for independent per-person crops
            options = FaceLandmarkerOptions(
                base_options=base_options,
                running_mode=RunningMode.IMAGE,
                num_faces=1,
                min_face_detection_confidence=0.4,
                min_face_presence_confidence=0.4,
            )
            self.face_landmarker = FaceLandmarker.create_from_options(options)
            print("[VideoIngest] FaceLandmarker loaded (per-person crop mode).")
        else:
            print("[VideoIngest] WARNING: face_landmarker.task not found. Face detection skipped.")

        if not self._open_capture(self.source):
            if not self._fail_over_to_fallback():
                print("[VideoIngest] ERROR: could not open any source. Stopping.")
                self._running = False
                return

        consecutive_failures = 0

        while self._running:
            if self.capture is None:
                break

            ret, frame = self.capture.read()

            if not ret:
                currently_on_live = self._looks_like_live_source(self.source)

                if currently_on_live and not self.is_fallback_active:
                    consecutive_failures += 1
                    print(f"[VideoIngest] Frame failed ({consecutive_failures}/{self.max_consecutive_failures})")
                    if consecutive_failures >= self.max_consecutive_failures:
                        print("[VideoIngest] Connection LOST. Switching to fallback...")
                        if self._fail_over_to_fallback():
                            consecutive_failures = 0
                            continue
                        else:
                            break
                    time.sleep(0.2)
                    continue

                elif not currently_on_live:
                    self._flush_active_tracks()
                    print("[VideoIngest] Local video reached end -- looping.")
                    self.capture.set(cv2.CAP_PROP_POS_FRAMES, 0)
                    continue

                else:
                    break

            consecutive_failures = 0
            h, w, _ = frame.shape
            now = time.time()
            now_utc = datetime.now(timezone.utc)

            zone_bbox = resolve_bbox(self.zone_config, w, h)
            zx1, zy1, zx2, zy2 = zone_bbox

            # Draw zone boundary
            cv2.rectangle(frame, (zx1, zy1), (zx2, zy2), (255, 0, 0), 2)
            cv2.putText(
                frame,
                f"ZONE:{self.active_zone_id} {self.zone_config['zone_name']}",
                (zx1, max(20, zy1 - 10)),
                cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 0, 0), 2
            )

            # --- YOLO Person Detection & Tracking ---
            current_frame_tracks = set()
            person_bboxes = []

            try:
                results = self.model.track(
                    frame, persist=True, verbose=False, classes=[0]
                )

                if results and results[0].boxes is not None:
                    for box in results[0].boxes:
                        coords = box.xyxy[0]
                        if hasattr(coords, "cpu"):
                            coords = coords.cpu().numpy()
                        x1, y1, x2, y2 = map(int, coords[:4])
                        track_id = int(box.id[0].item()) if box.id is not None else -1
                        if track_id == -1:
                            continue

                        # Collect bbox for the live fading heatmap overlay
                        person_bboxes.append((x1, y1, x2, y2))

                        cx, cy = (x1 + x2) // 2, (y1 + y2) // 2
                        in_zone = is_inside_bbox((cx, cy), zone_bbox)

                        if in_zone:
                            current_frame_tracks.add(track_id)

                            # Start or resume session (anti-split merge within cooldown)
                            if track_id not in self.active_tracks:
                                recent = self.recently_closed.get(track_id)
                                if recent and (now - recent[0]) <= REENTRY_COOLDOWN_SEC:
                                    # Re-open previous session instead of splitting into a new row
                                    _, prev_data = self.recently_closed.pop(track_id)
                                    prev_data["last_seen"] = now
                                    prev_data["last_seen_utc"] = now_utc
                                    self.active_tracks[track_id] = prev_data
                                else:
                                    self.active_tracks[track_id] = {
                                        "session_id": str(uuid.uuid4()),
                                        "start_time": now,
                                        "enter_timestamp": now_utc,
                                        "last_seen": now,
                                        "last_seen_utc": now_utc,
                                        "gaze_frames": 0,
                                        "face_detected_frames": 0,
                                        "total_frames": 0,
                                    }

                            # Per-person gaze detection
                            face_detected, is_gazing, pitch, yaw = self._detect_person_gaze(
                                frame, (x1, y1, x2, y2)
                            )

                            td = self.active_tracks[track_id]
                            td["last_seen"] = now
                            td["last_seen_utc"] = now_utc
                            td["total_frames"] += 1
                            if face_detected:
                                td["face_detected_frames"] += 1
                                if is_gazing:
                                    td["gaze_frames"] += 1

                            # Per-person visual annotation
                            if not face_detected:
                                color = (180, 180, 180)
                                label = f"ID:{track_id} [ZONE] Face N/A"
                            elif is_gazing:
                                color = (0, 255, 0)
                                label = f"ID:{track_id} [GAZE] Yaw:{yaw:.0f}"
                            else:
                                color = (0, 165, 255)
                                label = f"ID:{track_id} [AWAY] Yaw:{yaw:.0f}" if yaw is not None else f"ID:{track_id} [ZONE]"
                        else:
                            color = (120, 120, 120)
                            label = f"ID:{track_id}"

                        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
                        cv2.putText(
                            frame, label, (x1, max(20, y1 - 10)),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2
                        )

            except Exception as e:
                print(f"[VideoIngest] YOLO error (skipping frame): {e}")

            # --- Exit Detection: move to recently_closed after grace period ---
            stale_ids = [
                tid for tid, data in self.active_tracks.items()
                if tid not in current_frame_tracks
                and (now - data["last_seen"]) > GRACE_PERIOD_SEC
            ]
            for tid in stale_ids:
                data = self.active_tracks.pop(tid)
                self.recently_closed[tid] = (now, data)

            # Commit sessions whose re-entry cooldown has expired
            expired_ids = [
                tid for tid, (closed_ts, _) in self.recently_closed.items()
                if (now - closed_ts) > REENTRY_COOLDOWN_SEC
            ]
            for tid in expired_ids:
                _, data = self.recently_closed.pop(tid)
                self._commit_session_data(tid, data)

            # Render live fading heatmap overlay under tracked shoppers
            frame = self.heatmap_overlay.update_and_render(frame, person_bboxes)

            # Store latest annotated frame for /api/video/stream
            ok, jpeg_buffer = cv2.imencode(".jpg", frame)
            with self._lock:
                self.frame_count += 1
                if ok:
                    self.latest_jpeg = jpeg_buffer.tobytes()
                self.latest_metadata = {
                    "frame_count": self.frame_count,
                    "resolution": f"{w}x{h}",
                    "timestamp": now,
                    "active_source": str(self.source),
                    "source_mode": self.source_mode,
                    "is_fallback_active": self.is_fallback_active,
                    "zone_id": self.active_zone_id,
                    "store_name": self.zone_config["store_name"],
                    "department": self.zone_config["department"],
                    "zone_name": self.zone_config["zone_name"],
                    "active_tracks_in_zone": len(self.active_tracks),
                }

        self._flush_active_tracks()
        if self.capture is not None:
            self.capture.release()
        print("[VideoIngest] Capture released. Thread stopping.")

    def _commit_session_data(self, track_id: int, data: Dict[str, Any]):
        dwell_sec = data["last_seen"] - data["start_time"]
        if dwell_sec < MIN_DWELL_SEC:
            return

        total_frames = max(data["total_frames"], 1)
        face_frames = data["face_detected_frames"]
        gaze_measurable = (face_frames / total_frames) >= MIN_FACE_RATIO

        if gaze_measurable:
            gaze_ratio = data["gaze_frames"] / max(face_frames, 1)
            gaze_sec = dwell_sec * gaze_ratio
            gaze_status = "measured"
        else:
            gaze_sec = 0.0
            gaze_status = "not_measurable"

        self._log_shopper_session(
            session_id=data["session_id"],
            track_id=track_id,
            zone_id=self.active_zone_id,
            enter_timestamp=data["enter_timestamp"],
            exit_timestamp=data["last_seen_utc"],
            dwell_sec=dwell_sec,
            gaze_sec=gaze_sec,
            gaze_measurable=gaze_measurable,
            gaze_status=gaze_status,
            face_detected_frames=face_frames,
            total_frames=data["total_frames"],
        )

    def _flush_active_tracks(self):
        """Save all active and cooldown-pending sessions when video loops or server stops."""
        for tid, data in list(self.active_tracks.items()):
            self._commit_session_data(tid, data)
        self.active_tracks.clear()

        for tid, (_, data) in list(self.recently_closed.items()):
            self._commit_session_data(tid, data)
        self.recently_closed.clear()

    def _log_shopper_session(
        self,
        session_id: str,
        track_id: int,
        zone_id: int,
        enter_timestamp: datetime,
        exit_timestamp: datetime,
        dwell_sec: float,
        gaze_sec: float,
        gaze_measurable: bool,
        gaze_status: str,
        face_detected_frames: int,
        total_frames: int,
    ):
        if dwell_sec < MIN_DWELL_SEC:
            return

        engagement_score = calculate_engagement_score(dwell_sec, gaze_sec, gaze_measurable)

        db = SessionLocal()
        try:
            log_entry = ShopperDwellLog(
                session_id=session_id,
                track_id=track_id,
                zone_id=zone_id,
                store_name=self.zone_config.get("store_name"),
                department=self.zone_config.get("department"),
                zone_name=self.zone_config.get("zone_name"),
                source_mode=self.source_mode,
                enter_timestamp=enter_timestamp,
                exit_timestamp=exit_timestamp,
                dwell_duration_sec=round(dwell_sec, 2),
                gaze_duration_sec=round(gaze_sec, 2) if gaze_measurable else None,
                gaze_measurable=gaze_measurable,
                gaze_status=gaze_status,
                face_detected_frames=face_detected_frames,
                total_frames=total_frames,
                engagement_score=round(engagement_score, 2),
            )
            db.add(log_entry)
            db.commit()
            print(
                f"[DB LOG SUCCESS] Track #{track_id} | Zone: {zone_id} | "
                f"Dwell: {dwell_sec:.2f}s | Gaze: {gaze_sec:.2f}s ({gaze_status}) | "
                f"Score: {engagement_score}"
            )
        except Exception as e:
            db.rollback()
            print(f"[DB ERROR] Track #{track_id}: {e}")
        finally:
            db.close()

    def get_latest_jpeg(self) -> Optional[bytes]:
        with self._lock:
            return self.latest_jpeg

    def get_latest_metadata(self) -> Dict[str, Any]:
        with self._lock:
            return dict(self.latest_metadata)

    def stop_processing(self):
        self._running = False
        if self._thread:
            self._thread.join(timeout=3)
        print("[VideoIngest] Stopped.")


