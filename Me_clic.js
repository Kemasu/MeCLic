import React, { useState, useRef } from 'react';
import { 
  UploadCloud, 
  Stethoscope, 
  AlertTriangle, 
  FileText, 
  CheckCircle, 
  BookOpen, 
  Loader2,
  X,
  Volume2,
  Languages,
  Accessibility
} from 'lucide-react';

const apiKey = ""; 

/**
 * Convertit un fichier en chaîne Base64
 */
const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = (error) => reject(error);
  });
};

/**
 * Utilitaire de requête avec mécanisme de répétition (backoff exponentiel)
 */
const fetchWithRetry = async (url, options, retries = 5) => {
  const delays = [1000, 2000, 4000, 8000, 16000];
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url, options);
      if (!response.ok) throw new Error(`Erreur HTTP ! statut : ${response.status}`);
      return await response.json();
    } catch (error) {
      if (i === retries - 1) throw error;
      await new Promise(resolve => setTimeout(resolve, delays[i]));
    }
  }
};

export default function App() {
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const fileInputRef = useRef(null);

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file && file.type.startsWith('image/')) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
      setResult(null);
      setError(null);
    }
  };

  const clearSelection = () => {
    setImageFile(null);
    setImagePreview(null);
    setResult(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const analyzeDocument = async () => {
    if (!imageFile) return;
    setLoading(true);
    setError(null);
    try {
      const base64Data = await fileToBase64(imageFile);
      const systemPrompt = `Tu es un assistant médical universel. Ton but est de rendre les documents médicaux accessibles à TOUS.
      1. Résumé : 20 mots max, langage ultra-simple (niveau école primaire).
      2. Lexique : Explique chaque terme technique simplement.
      3. Instructions : Liste claire des étapes à suivre.
      4. Ton : Bienveillant et apaisant.`;

      const schema = {
        type: "OBJECT",
        properties: {
          documentType: { type: "STRING" },
          summary: { type: "STRING" },
          terms: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: { 
                term: { type: "STRING" }, 
                explanation: { type: "STRING" } 
              }
            }
          },
          instructions: { type: "ARRAY", items: { type: "STRING" } }
        },
        required: ["documentType", "summary", "terms", "instructions"]
      };

      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;
      const responseData = await fetchWithRetry(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ 
            role: "user", 
            parts: [
              { text: "Analyse ce document." }, 
              { inlineData: { mimeType: imageFile.type, data: base64Data } }
            ] 
          }],
          systemInstruction: { parts: [{ text: systemPrompt }] },
          generationConfig: { 
            responseMimeType: "application/json", 
            responseSchema: schema 
          }
        })
      });

      const parsed = JSON.parse(responseData.candidates[0].content.parts[0].text);
      setResult(parsed);
    } catch (err) {
      setError("Désolé, je n'ai pas pu lire le document. Vérifiez la netteté de la photo.");
    } finally {
      setLoading(false);
    }
  };

  const playAudio = async (text) => {
    if (isSpeaking) return;
    setIsSpeaking(true);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`;
      const responseData = await fetchWithRetry(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Lis ceci avec une voix douce : ${text}` }] }],
          generationConfig: { 
            responseModalities: ["AUDIO"], 
            speechConfig: { 
              voiceConfig: { 
                prebuiltVoiceConfig: { voiceName: "Aoede" } 
              } 
            } 
          },
          model: "gemini-2.5-flash-preview-tts"
        })
      });

      const audioData = responseData.candidates[0].content.parts[0].inlineData.data;
      const audioBlob = new Blob([Uint8Array.from(atob(audioData), c => c.charCodeAt(0))], { type: 'audio/wav' });
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      audio.onended = () => setIsSpeaking(false);
      audio.play().catch(() => setIsSpeaking(false));
    } catch (err) {
      setIsSpeaking(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans p-4 md:p-8">
      <header className="max-w-2xl mx-auto flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="bg-teal-600 p-2 rounded-lg shadow-sm">
            <Stethoscope className="text-white w-6 h-6" />
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight">MediClic</h1>
        </div>
        <Accessibility className="text-slate-400 w-6 h-6" />
      </header>

      <main className="max-w-2xl mx-auto space-y-6">
        <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl flex gap-3 shadow-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          <p className="text-sm text-amber-900 leading-tight font-medium">
            Rappel : Cette application aide à comprendre, mais ne remplace pas l'avis d'un médecin.
          </p>
        </div>

        {!result && !loading && (
          <div className="bg-white p-8 rounded-3xl shadow-xl border-4 border-white text-center space-y-6 transition-all">
            <h2 className="text-3xl font-extrabold text-slate-800">Bonjour.</h2>
            <p className="text-lg text-slate-600 leading-relaxed">
              Prenez en photo votre document médical pour une explication simple.
            </p>
            
            {!imagePreview ? (
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="w-full aspect-square max-w-[240px] mx-auto flex flex-col items-center justify-center gap-4 bg-teal-50 border-4 border-dashed border-teal-200 rounded-full hover:bg-teal-100 transition-all group focus:outline-none focus:ring-4 focus:ring-teal-200"
              >
                <input 
                  type="file" 
                  accept="image/*" 
                  className="hidden" 
                  ref={fileInputRef} 
                  onChange={handleImageChange} 
                />
                <UploadCloud className="w-12 h-12 text-teal-600 group-hover:scale-110 transition-transform" />
                <span className="text-teal-700 font-bold px-6">Appuyer ici</span>
              </button>
            ) : (
              <div className="space-y-6">
                <div className="relative inline-block">
                  <img src={imagePreview} className="max-h-64 mx-auto rounded-2xl shadow-md border-4 border-white" alt="Aperçu" />
                  <button 
                    onClick={clearSelection} 
                    className="absolute -top-3 -right-3 bg-white text-red-500 rounded-full p-2 shadow-lg border border-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <button 
                  onClick={analyzeDocument}
                  className="w-full bg-teal-600 text-white py-5 rounded-2xl text-xl font-black shadow-lg hover:bg-teal-700 active:scale-95 transition-all"
                >
                  Explique-moi ça
                </button>
              </div>
            )}
            {error && (
              <p className="text-red-600 bg-red-50 p-4 rounded-xl font-bold border border-red-100">
                {error}
              </p>
            )}
          </div>
        )}

        {loading && (
          <div className="bg-white p-12 rounded-3xl shadow-xl text-center space-y-6">
            <Loader2 className="w-16 h-16 text-teal-600 animate-spin mx-auto" />
            <div className="space-y-2">
              <p className="text-2xl font-bold text-slate-800">Lecture en cours...</p>
              <p className="text-slate-500 italic">Simplification du jargon médical.</p>
            </div>
          </div>
        )}

        {result && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-white p-8 rounded-3xl shadow-xl border-t-8 border-teal-500 relative">
              <div className="flex justify-between items-center mb-6">
                <span className="bg-teal-100 text-teal-800 text-xs font-black px-4 py-1.5 rounded-full uppercase tracking-widest">
                  {result.documentType}
                </span>
                <button 
                  onClick={() => playAudio(result.summary)}
                  disabled={isSpeaking}
                  className={`p-4 rounded-full shadow-lg transition-all flex items-center gap-2 ${
                    isSpeaking 
                    ? 'bg-orange-100 text-orange-600' 
                    : 'bg-teal-600 text-white hover:bg-teal-700'
                  }`}
                >
                  <Volume2 className={`w-6 h-6 ${isSpeaking ? 'animate-pulse' : ''}`} />
                  {isSpeaking && <span className="text-xs font-bold">Lecture...</span>}
                </button>
              </div>
              <h3 className="text-2xl font-black text-slate-900 mb-4">L'essentiel :</h3>
              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 text-xl text-slate-700 leading-relaxed font-semibold italic">
                "{result.summary}"
              </div>
            </div>

            <div className="bg-white p-8 rounded-3xl shadow-xl space-y-6">
              <h4 className="text-xl font-bold flex items-center gap-3 text-slate-800">
                <BookOpen className="text-blue-500 w-6 h-6" /> Les mots expliqués
              </h4>
              <div className="space-y-4">
                {result.terms && result.terms.map((t, i) => (
                  <div key={i} className="bg-blue-50/40 p-5 rounded-2xl border border-blue-100">
                    <span className="text-lg font-black text-slate-900 block mb-1 underline decoration-blue-200 decoration-4 underline-offset-4">{t.term}</span>
                    <span className="text-lg text-slate-600 leading-snug font-medium">{t.explanation}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-slate-900 p-8 rounded-3xl shadow-2xl text-white">
              <h4 className="text-xl font-bold flex items-center gap-3 mb-8">
                <CheckCircle className="text-teal-400 w-7 h-7" /> Actions recommandées :
              </h4>
              <div className="space-y-4">
                {result.instructions && result.instructions.map((inst, i) => (
                  <div key={i} className="flex gap-5 items-center bg-white/5 p-6 rounded-2xl border border-white/10">
                    <div className="bg-teal-400 text-teal-950 w-10 h-10 rounded-full flex items-center justify-center font-black shrink-0 text-lg">
                      {i + 1}
                    </div>
                    <p className="text-xl font-bold leading-tight">{inst}</p>
                  </div>
                ))}
              </div>
            </div>

            <button 
              onClick={clearSelection} 
              className="w-full py-6 text-slate-400 text-lg font-bold hover:text-teal-600 transition-all flex items-center justify-center gap-3"
            >
              <X className="w-6 h-6" /> Recommencer
            </button>
          </div>
        )}

        <footer className="text-center py-12">
          <div className="flex justify-center gap-4 text-slate-300">
            <Languages className="w-5 h-5" />
            <span className="text-[10px] font-black uppercase tracking-widest">MediClic • Santé pour tous</span>
          </div>
        </footer>
      </main>
    </div>
  );
}