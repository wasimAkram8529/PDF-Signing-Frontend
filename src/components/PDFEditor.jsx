import React, { useState, useRef, useEffect, useCallback } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { Rnd } from "react-rnd";
import SignatureBox from "./SignatureBox";
import axios from "axios";
import workerURL from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerURL;

export default function PDFEditor({ pdfUrl }) {
  const [numPages, setNumPages] = useState(null);
  const [pageRects, setPageRects] = useState({});
  const [fields, setFields] = useState([]);
  const [selectedFieldType, setSelectedFieldType] = useState("signature");
  const [previewSignature, setPreviewSignature] = useState(null);
  const [signedPdfUrl, setSignedPdfUrl] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [pdfWidth, setPdfWidth] = useState(
    window.innerWidth < 800 ? window.innerWidth - 40 : 800
  );

  const pdfWrapperRef = useRef(null);
  const pageContainerRefs = useRef({});
  const resizeObservers = useRef({});

  const measurePage = useCallback((pageIndex) => {
    const element = pageContainerRefs.current[pageIndex];
    if (!element) return;

    const rect = element.getBoundingClientRect();
    const newRect = {
      width: rect.width,
      height: rect.height,
      left: rect.left,
      top: rect.top,
    };

    setPageRects((oldRects) => {
      const prevRect = oldRects[pageIndex];
      if (
        prevRect &&
        Math.abs(prevRect.width - newRect.width) < 0.5 &&
        Math.abs(prevRect.height - newRect.height) < 0.5
      ) {
        return oldRects;
      }
      return { ...oldRects, [pageIndex]: newRect };
    });
  }, []);

  function attachResizeObserver(pageIndex) {
    const element = pageContainerRefs.current[pageIndex];
    if (!element || resizeObservers.current[pageIndex]) return;

    const observer = new ResizeObserver(() => measurePage(pageIndex));
    observer.observe(element);
    resizeObservers.current[pageIndex] = observer;
  }

  useEffect(() => {
    return () => {
      Object.values(resizeObservers.current).forEach((observer) =>
        observer.disconnect()
      );
      resizeObservers.current = {};
    };
  }, []);

  function onDocumentLoadSuccess(document) {
    setNumPages(document.numPages);
    setPageRects({});
  }

  function onPageRendered(pageIndex) {
    const container = document.getElementById(`page-${pageIndex}-container`);
    const pageElement =
      container?.querySelector(".react-pdf__Page") || container;

    pageContainerRefs.current[pageIndex] = pageElement;
    measurePage(pageIndex);
    attachResizeObserver(pageIndex);
  }

  useEffect(() => {
    for (let i = 0; i < (numPages || 0); i++) measurePage(i);
  }, [pdfWidth, numPages, measurePage]);

  useEffect(() => {
    function updatePdfWidth() {
      if (pdfWrapperRef.current) {
        const newWidth = pdfWrapperRef.current.clientWidth - 20;
        setPdfWidth(Math.min(newWidth, 800));
      }
    }
    updatePdfWidth();
    window.addEventListener("resize", updatePdfWidth);
    window.addEventListener("orientationchange", updatePdfWidth);

    return () => {
      window.removeEventListener("resize", updatePdfWidth);
      window.removeEventListener("orientationchange", updatePdfWidth);
    };
  }, []);

  function updateFieldValue(fieldId, value) {
    setFields((oldFields) =>
      oldFields.map((field) =>
        field.id === fieldId ? { ...field, value } : field
      )
    );
  }

  function addField(pageIndex) {
    const rect = pageRects[pageIndex];
    if (!rect) return alert("Wait until the PDF renders");

    setFields((oldFields) => [
      ...oldFields,
      {
        id: Date.now(),
        pageIndex,
        type: selectedFieldType,
        xPct: 0.4,
        yPct: 0.46,
        wPct: 0.2,
        hPct: 0.08,
      },
    ]);
  }

  function updateFieldNormalized(id, pageIndex, px, py, pw, ph) {
    const rect = pageRects[pageIndex];
    if (!rect) return;

    setFields((oldFields) =>
      oldFields.map((field) =>
        field.id === id
          ? {
              ...field,
              xPct: px / rect.width,
              yPct: py / rect.height,
              wPct: pw / rect.width,
              hPct: ph / rect.height,
            }
          : field
      )
    );
  }

  function handleImageUpload(event, fieldId) {
    const file = event.target.files[0];
    if (!file) return;
    if (file.type !== "image/png") return alert("Only PNG images allowed");

    const reader = new FileReader();
    reader.onloadend = () => updateFieldValue(fieldId, reader.result);
    reader.readAsDataURL(file);
  }

  async function handleSignAndSend() {
    if (!previewSignature && fields.some((field) => field.type === "signature"))
      return alert("Please provide a signature");

    setIsProcessing(true);
    setSignedPdfUrl(null);

    const payload = {
      pdfId: "sample",
      signatureBase64: previewSignature,
      fields,
    };

    try {
      const backend = import.meta.env.VITE_BACKEND || "http://localhost:5000";
      const response = await axios.post(`${backend}/sign-pdf`, payload);

      if (response.data?.url) {
        setSignedPdfUrl(response.data.url);
        alert("PDF signed successfully");
      }
    } catch (error) {
      alert("Signing failed");
    } finally {
      setIsProcessing(false);
    }
  }

  function renderOverlayFields(pageIndex) {
    const rect = pageRects[pageIndex];
    if (!rect) return null;

    return fields
      .filter((field) => field.pageIndex === pageIndex)
      .map((field) => {
        const left = field.xPct * rect.width;
        const top = field.yPct * rect.height;
        const width = field.wPct * rect.width;
        const height = field.hPct * rect.height;

        return (
          <Rnd
            key={field.id}
            size={{ width, height }}
            position={{ x: left, y: top }}
            bounds={`#page-${pageIndex}-container`}
            dragHandleClassName="drag-handle"
            className="rnd-box"
            onDragStop={(e, d) =>
              updateFieldNormalized(
                field.id,
                pageIndex,
                d.x,
                d.y,
                width,
                height
              )
            }
            onResizeStop={(e, dir, ref, delta, pos) =>
              updateFieldNormalized(
                field.id,
                pageIndex,
                pos.x,
                pos.y,
                ref.offsetWidth,
                ref.offsetHeight
              )
            }
          >
            <div className="field-box">
              <div className="drag-handle">
                <span>::::</span>
              </div>

              <div className="field-content">
                {field.type === "text" && (
                  <textarea
                    className="text-area"
                    value={field.value || ""}
                    placeholder="Type here..."
                    onChange={(e) => updateFieldValue(field.id, e.target.value)}
                  />
                )}

                {field.type === "date" && (
                  <input
                    type="date"
                    className="date-input-box"
                    value={field.value || ""}
                    onChange={(e) => updateFieldValue(field.id, e.target.value)}
                  />
                )}

                {field.type === "image" && (
                  <div className="image-field-wrapper">
                    {field.value ? (
                      <img src={field.value} className="field-image" />
                    ) : (
                      <span className="upload-placeholder">Upload PNG</span>
                    )}
                    <input
                      type="file"
                      accept="image/png"
                      className="hidden-file-input"
                      onChange={(e) => handleImageUpload(e, field.id)}
                    />
                  </div>
                )}

                {(field.type === "signature" || field.type === "radio") && (
                  <div className="field-label">{field.type}</div>
                )}
              </div>
            </div>
          </Rnd>
        );
      });
  }

  return (
    <div className="pdf-editor-container">
      <div className="controls">
        <label>Field type: </label>
        <select
          value={selectedFieldType}
          onChange={(e) => setSelectedFieldType(e.target.value)}
        >
          <option value="signature">Signature</option>
          <option value="text">Text</option>
          <option value="image">Image</option>
          <option value="date">Date</option>
          <option value="radio">Radio</option>
        </select>

        <button className="btn-action" onClick={() => addField(0)}>
          Add to Page 1
        </button>

        <button
          className="btn-action"
          onClick={handleSignAndSend}
          disabled={isProcessing}
        >
          {isProcessing ? "Processing..." : "Sign & Burn"}
        </button>

        {signedPdfUrl && (
          <a href={signedPdfUrl} target="_blank" className="btn-download">
            View Signed PDF
          </a>
        )}
      </div>

      <div className="editor-layout">
        <div className="sidebar">
          <h4>Signature Pad</h4>
          <SignatureBox onChange={(data) => setPreviewSignature(data)} />

          {previewSignature && (
            <div className="preview-container">
              <img src={previewSignature} className="preview-image" />
            </div>
          )}
        </div>

        <div className="pdf-document-wrapper" ref={pdfWrapperRef}>
          <Document file={pdfUrl} onLoadSuccess={onDocumentLoadSuccess}>
            {Array.from(new Array(numPages), (x, pageIndex) => (
              <div
                id={`page-${pageIndex}-container`}
                key={pageIndex}
                className="page-container"
                style={{ width: pdfWidth }}
              >
                <Page
                  pageNumber={pageIndex + 1}
                  width={pdfWidth}
                  onRenderSuccess={() => onPageRendered(pageIndex)}
                />

                <div className="overlay-layer">
                  <div className="overlay-content">
                    {renderOverlayFields(pageIndex)}
                  </div>
                </div>
              </div>
            ))}
          </Document>
        </div>
      </div>
    </div>
  );
}
