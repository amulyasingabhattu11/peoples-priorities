import { useState, useRef } from "react";
import { submitRequest } from "../lib/firestoreService.js";

const CATEGORIES = [
  { value: "", label: "AI will detect — or choose manually" },
  { value: "education", label: "Education" },
  { value: "health", label: "Health" },
  { value: "roads", label: "Roads & Transport" },
  { value: "water", label: "Water Supply" },
  { value: "sanitation", label: "Sanitation" },
  { value: "employment", label: "Employment" },
  { value: "agriculture", label: "Agriculture" },
  { value: "electricity", label: "Electricity" },
  { value: "housing", label: "Housing" },
  { value: "other", label: "Other" }
];

export default function SubmitPage() {
  const [form, setForm] = useState({
    name: "", phone: "", ward_village: "", category: "", description: "", consent: false
  });
  const [voiceBlob, setVoiceBlob] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [location, setLocation] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  function handleChange(e) {
    const { name, value, type, checked } = e.target;
    setForm(f => ({ ...f, [name]: type === "checkbox" ? checked : value }));
  }

  // ── Voice recording ───────────────────────────────────────────────────────

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      recorder.ondataavailable = e => chunksRef.current.push(e.data);
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setVoiceBlob(blob);
        stream.getTracks().forEach(t => t.stop());
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => setRecordingTime(t => t + 1), 1000);
    } catch {
      setError("Microphone access denied. Please allow microphone access or type your request instead.");
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
    clearInterval(timerRef.current);
    setIsRecording(false);
  }

  function clearVoice() {
    setVoiceBlob(null);
    setRecordingTime(0);
  }

  // ── GPS Location with reverse geocoding ───────────────────────────────────

  function captureLocation() {
    if (!navigator.geolocation) return setError("Geolocation not supported in this browser.");
    navigator.geolocation.getCurrentPosition(
      async pos => {
        const { latitude: lat, longitude: lng } = pos.coords;
        setLocation({ lat, lng });

        // Reverse geocode using free OpenStreetMap Nominatim
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`
          );
          const data = await resp.json();
          if (data?.address) {
            const a = data.address;
            const parts = [
              a.suburb || a.neighbourhood || a.village || a.town || a.city_district,
              a.city || a.town || a.county,
              a.state
            ].filter(Boolean);
            const address = parts.join(", ");
            if (address) setForm(f => ({ ...f, ward_village: address }));
          }
        } catch {
          // Silent fallback — coordinates are still stored
        }
      },
      () => setError("Could not get location. Please enter your ward/village name manually.")
    );
  }

  // ── Submit ────────────────────────────────────────────────────────────────

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    if (!form.consent) return setError("Please accept the consent terms before submitting.");
    if (!form.description.trim() && !voiceBlob) {
      return setError("Please describe your request in the text box or record a voice note.");
    }

    setSubmitting(true);
    try {
      let voice_note_base64 = null, voice_note_mime = null;
      if (voiceBlob) {
        voice_note_base64 = await blobToBase64(voiceBlob);
        voice_note_mime = voiceBlob.type;
      }

      let photo_base64 = null, photo_mime = null;
      if (photoFile) {
        photo_base64 = await blobToBase64(photoFile);
        photo_mime = photoFile.type;
      }

      const data = await submitRequest({
        name: form.name,
        phone: form.phone,
        ward_village: form.ward_village,
        category: form.category,
        description: form.description,
        lat: location?.lat || null,
        lng: location?.lng || null,
        voice_note_base64,
        voice_note_mime,
        photo_base64,
        photo_mime
      });

      setResult(data);
    } catch (err) {
      setError("Submission failed: " + err.message);
    } finally {
      setSubmitting(false);
    }
  }

  // ── Success screen ────────────────────────────────────────────────────────

  if (result) {
    return (
      <div className="card">
        <div className="alert alert-success">✅ Your request has been submitted successfully!</div>
        <div className="tracking-badge">
          <span>Your Tracking ID</span>
          <span className="tracking-id">{result.tracking_id}</span>
          <small>Save this ID to check the status of your request</small>
        </div>
        <button className="btn btn-primary btn-full" onClick={() => {
          navigator.clipboard?.writeText(result.tracking_id);
          alert("Tracking ID copied!");
        }}>📋 Copy Tracking ID</button>
        <p style={{ marginTop: "1rem", textAlign: "center" }}>
          <a href={`/status?id=${result.tracking_id}`}>Check submission status →</a>
        </p>
        <button className="btn btn-outline btn-full" style={{ marginTop: ".5rem" }}
          onClick={() => {
            setResult(null);
            setForm({ name: "", phone: "", ward_village: "", category: "", description: "", consent: false });
            setVoiceBlob(null);
            setPhotoFile(null);
            setLocation(null);
          }}>
          Submit another request
        </button>
      </div>
    );
  }

  // ── Form ──────────────────────────────────────────────────────────────────

  return (
    <form onSubmit={handleSubmit}>
      <div className="card">
        <h2 style={{ marginBottom: "1rem" }}>Submit a Development Request</h2>
        <p style={{ marginBottom: "1.25rem", color: "var(--color-text-secondary)", fontSize: ".9rem" }}>
          Tell us what your community needs — in any language. Your voice matters.
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        <div className="form-group">
          <label htmlFor="name">Your Name <span style={{ fontWeight: 400, color: "var(--color-text-secondary)" }}>(optional)</span></label>
          <input id="name" name="name" value={form.name} onChange={handleChange} placeholder="Ramesh Kumar" />
        </div>

        <div className="form-group">
          <label htmlFor="phone">Phone Number <span style={{ fontWeight: 400, color: "var(--color-text-secondary)" }}>(optional — to receive status updates)</span></label>
          <input id="phone" name="phone" type="tel" value={form.phone} onChange={handleChange} placeholder="+91 XXXXX XXXXX" />
        </div>

        <div className="form-group">
          <label htmlFor="ward_village">Village / Ward *</label>
          <input id="ward_village" name="ward_village" value={form.ward_village} onChange={handleChange}
            placeholder="e.g. Ward 7, Nagpur or Ralegaon Village" required />
          <p className="form-hint">
            Or <button type="button" className="btn btn-outline" style={{ padding: ".2rem .6rem", fontSize: ".8rem" }} onClick={captureLocation}>
              📍 Use my GPS location
            </button>
            {location && <span style={{ color: "var(--color-success)", marginLeft: ".5rem" }}>✓ Location captured</span>}
          </p>
        </div>

        <div className="form-group">
          <label htmlFor="category">Category</label>
          <select id="category" name="category" value={form.category} onChange={handleChange}>
            {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <p className="form-hint">AI will auto-detect the category from your description if left blank.</p>
        </div>

        <div className="form-group">
          <label htmlFor="description">Describe the Issue *</label>
          <textarea id="description" name="description" value={form.description} onChange={handleChange}
            placeholder="Write in any language — Hindi, Marathi, English, or any regional language. Example: हमारे वार्ड में हैंडपंप टूटा हुआ है।" />
          <p className="form-hint">Write in any language. AI will process it automatically.</p>
        </div>

        <div className="form-group">
          <label>Voice Note <span style={{ fontWeight: 400, color: "var(--color-text-secondary)" }}>(optional)</span></label>
          {!voiceBlob && !isRecording && (
            <button type="button" className="btn btn-outline" onClick={startRecording}>🎙️ Record Voice Note</button>
          )}
          {isRecording && (
            <div className="recorder-wrapper">
              <div className="recording-indicator" />
              <span>Recording... {recordingTime}s</span>
              <button type="button" className="btn btn-danger" onClick={stopRecording}>⏹ Stop</button>
            </div>
          )}
          {voiceBlob && !isRecording && (
            <div className="recorder-wrapper">
              <span>✅ Voice note recorded ({Math.round(voiceBlob.size / 1024)}KB)</span>
              <audio controls src={URL.createObjectURL(voiceBlob)} style={{ height: "32px" }} />
              <button type="button" className="btn btn-outline" onClick={clearVoice}>Remove</button>
            </div>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="photo">Photo <span style={{ fontWeight: 400, color: "var(--color-text-secondary)" }}>(optional — show the problem)</span></label>
          <input id="photo" type="file" accept="image/*" capture="environment"
            onChange={e => setPhotoFile(e.target.files[0] || null)} />
          {photoFile && <p className="form-hint">✅ {photoFile.name} ({Math.round(photoFile.size / 1024)}KB)</p>}
        </div>

        <div className="form-group">
          <label style={{ display: "flex", alignItems: "flex-start", gap: ".5rem", cursor: "pointer" }}>
            <input type="checkbox" name="consent" checked={form.consent} onChange={handleChange}
              style={{ width: "auto", marginTop: ".2rem" }} required />
            <span style={{ fontSize: ".9rem" }}>
              I consent to my submission being processed and used (anonymously in aggregate) to help prioritize
              constituency development works. My personal details will not be shared publicly.
            </span>
          </label>
        </div>

        <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
          {submitting
            ? <><span className="spinner" /> Submitting...</>
            : "🚀 Submit Request"}
        </button>
      </div>
    </form>
  );
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
