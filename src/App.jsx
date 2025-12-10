import React from "react";
import PDFEditor from "./components/PDFEditor";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

function App() {
  return (
    <div style={{ padding: 16 }}>
      <h1>PDF Signing Editor</h1>
      <PDFEditor pdfUrl="/sample.pdf" />
    </div>
  );
}

export default App;
