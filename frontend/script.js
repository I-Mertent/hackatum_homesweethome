// --- CONFIGURATION ---
const API_URL = 'http://127.0.0.1:8000/chat';

// Bilder-Mapping: Welches Wort vom Backend gehört zu welchem Bild?
const EMOTIONS = {
    'neutral': './images/slime_neutral.png',
    'happy': './images/slime_happy.png',
    'sad': './images/slime_sad.png',
    'thinking': './images/slime_thinking.png',
    'celebrate': './images/slime_celebrate.png'
};

// State Variables
let chatHistory = [];          // Speichert den Verlauf für das Backend
let currentMessageChunks = []; // Für den Typing-Effekt
let currentChunkIndex = 0;     
let isTyping = false;          

// --- DOM ELEMENTS ---
const chatTextElement = document.getElementById('chat-text');
const userInput = document.getElementById('user-input');
const sendButton = document.getElementById('send-button');
const characterImage = document.getElementById('character');

// --- HELPER: Bild ändern ---
function setCharacterEmotion(emotion) {
    console.log("Changing emotion to:", emotion); // Debugging
    // Wenn die Emotion nicht existiert (z.B. Tippfehler), nimm neutral
    const imagePath = EMOTIONS[emotion] || EMOTIONS['neutral'];
    characterImage.src = imagePath;
}

// --- HELPER: Text in Stücke teilen (Chunking) ---
function chunkText(text, maxChunkLength = 80) {
    const chunks = [];
    let currentChunk = '';
    const words = text.split(' ');

    for (const word of words) {
        if ((currentChunk + ' ' + word).length > maxChunkLength) {
            chunks.push(currentChunk.trim());
            currentChunk = word;
        } else {
            currentChunk += (currentChunk === '' ? '' : ' ') + word;
        }
    }
    if (currentChunk.trim() !== '') chunks.push(currentChunk.trim());
    return chunks;
}

// --- HELPER: Text weiterklicken (Advance) ---
function advanceText() {
    // Wenn gerade getippt wird, brich ab (oder mach Instant-Finish, optional)
    if (isTyping) return;

    // Nächsten Chunk anzeigen
    if (currentChunkIndex < currentMessageChunks.length - 1) {
        currentChunkIndex++;
        const nextChunk = currentMessageChunks[currentChunkIndex];
        const indicator = (currentChunkIndex < currentMessageChunks.length - 1) ? ' ▼' : '';
        
        typeOutChunk(nextChunk + indicator);
    } else {
        // Text zu Ende: Input wieder freigeben
        currentMessageChunks = [];
        currentChunkIndex = 0;
        userInput.placeholder = "Type your message...";
        userInput.disabled = false;
        userInput.focus();
        
        // Optional: Nach dem Sprechen wieder neutral gucken?
        // setCharacterEmotion('neutral'); 
    }
}

// --- HELPER: Typing Effect ---
function typeOutChunk(text) {
    isTyping = true;
    chatTextElement.textContent = '';
    let charIndex = 0;
    const typingSpeed = 30; // Geschwindigkeit in ms

    function typeChar() {
        if (charIndex < text.length) {
            chatTextElement.textContent += text.charAt(charIndex);
            charIndex++;
            setTimeout(typeChar, typingSpeed);
        } else {
            isTyping = false;
        }
    }
    typeChar();
}

// --- MAIN FUNCTION: Nachricht senden ---
async function sendMessage() {
    // Wenn Text noch läuft -> Weiterklicken
    if (currentMessageChunks.length > 0 && !isTyping) {
        advanceText();
        return;
    }
    
    if (isTyping) return; // Blockieren während Typing

    const text = userInput.value.trim();
    if (!text) return;

    // 1. UI Updates
    userInput.value = '';
    userInput.disabled = true; 
    userInput.placeholder = "Thinking...";
    
    // Kirby denkt nach
    setCharacterEmotion('thinking');
    chatTextElement.textContent = "...";

    // 2. Request vorbereiten
    // Wir schicken die Nachricht + History an das Backend
    const payload = {
        message: text,
        history: chatHistory
    };

    try {
        // 3. Fetch an Python Backend
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) throw new Error("Netzwerk Fehler");

        const data = await response.json();
        
        // Daten vom Backend: { "response": "Hallo...", "emotion": "happy" }
        const botReply = data.response;
        const botEmotion = data.emotion || 'neutral';

        // 4. History updaten (damit der Bot Kontext behält)
        chatHistory.push({ role: "user", content: text });
        chatHistory.push({ role: "assistant", content: botReply });

        // 5. UI mit Antwort updaten
        setCharacterEmotion(botEmotion);
        
        // Text starten
        currentMessageChunks = chunkText(botReply);
        currentChunkIndex = -1; 
        advanceText(); 

    } catch (error) {
        console.error("Error:", error);
        chatTextElement.textContent = "Error: Backend ist offline!";
        setCharacterEmotion('sad');
        userInput.disabled = false;
    }
}

// --- EVENT LISTENERS ---
sendButton.addEventListener('click', sendMessage);

userInput.addEventListener('keypress', function(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        sendMessage();
    }
});

// --- INIT ---
window.onload = function() {
    setCharacterEmotion('neutral');
    // Startnachricht
    currentMessageChunks = ["Connection initialized.", "Hello! I am Homie, your financial coach. ▼"];
    currentChunkIndex = -1; 
    advanceText();
};