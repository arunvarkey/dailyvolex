`face_detection_full_range.tflite` is MediaPipe's BlazeFace, full range (Google; Apache License 2.0), as packed in
`face-detection-tflite` 0.6.0. It says where in a photograph a face is, so that a shot is not cut away from it. It does
not know, and is never asked, whose face it is (`automation/lib/faces.py`).
