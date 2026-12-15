from pathlib import Path
import cv2

root=Path(__file__).resolve().parent
source=Path(r"C:\Users\Ravi\AppData\Local\Temp\codex-clipboard-be638ba0-b935-44b3-bc86-e53b9cac5687.jpg")
image=cv2.imread(str(source),cv2.IMREAD_COLOR)
if image is None:
    raise SystemExit(f"Could not read supplied portrait: {source}")
height,width=image.shape[:2]
mask=cv2.ellipse(cv2.ellipse(cv2.ellipse(cv2.ellipse(
    __import__("numpy").zeros((height,width),dtype="uint8"),
    (239,191),(78,50),-4,0,360,255,-1),
    (371,190),(82,51),4,0,360,255,-1),
    (300,246),(49,52),0,0,360,255,-1),
    (305,297),(83,31),0,0,360,255,-1)
# Preserve the image's face, hair and lighting while clearing features that will be rebuilt as rigged geometry.
clean=cv2.inpaint(image,mask,17,cv2.INPAINT_TELEA)
clean=cv2.resize(clean,(1204,798),interpolation=cv2.INTER_CUBIC)
out=root/"face_projection_clean.png"
if not cv2.imwrite(str(out),clean):
    raise SystemExit(f"Could not write projection: {out}")
print(f"{out} {clean.shape[1]}x{clean.shape[0]} mask_px={int((mask>0).sum())}")
