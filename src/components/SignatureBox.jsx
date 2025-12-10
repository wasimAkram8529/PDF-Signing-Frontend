import SignaturePad from "signature_pad";
import { useRef, useEffect } from "react";

export default function SignatureBox({ onChange }) {
  const canvasRef = useRef(null);
  const padRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parentWidth = canvas.parentElement.clientWidth;

    canvas.width = parentWidth || 400;
    canvas.height = 160;

    padRef.current = new SignaturePad(canvas, {
      backgroundColor: "white",
      penColor: "black",
    });
  }, []);

  function clear() {
    padRef.current.clear();
  }

  function save() {
    const data = padRef.current.toDataURL("image/png");
    onChange(data);
  }

  return (
    <div style={{ width: "100%" }}>
      <canvas
        ref={canvasRef}
        style={{
          border: "1px solid #ccc",
          display: "block",
          maxWidth: "100%",
        }}
      ></canvas>
      <div style={{ marginTop: 10, display: "flex", gap: 10 }}>
        <button
          className="btn-action"
          onClick={clear}
          style={{ background: "#6c757d" }}
        >
          Clear
        </button>
        <button className="btn-action" onClick={save}>
          Save Signature
        </button>
      </div>
    </div>
  );
}
