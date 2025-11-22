// --- CONFIGURATION ---
const API_URL = 'http://127.0.0.1:8000/chat';

// Image mapping: which word from the backend belongs to which image?
const EMOTIONS = {
    'neutral': './images/slime_neutral.png',
    'happy': './images/slime_happy.png',
    'sad': './images/slime_sad.png',
    'thinking': './images/slime_thinking.png',
    'celebrate': './images/slime_celebrate.png'
};

// State Variables
let chatHistory = [];          // Stores the conversation history for the backend
let currentMessageChunks = []; // For the typing effect
let currentChunkIndex = 0;     
let isTyping = false;          

// --- DOM ELEMENTS ---
const chatTextElement = document.getElementById('chat-text');
const userInput = document.getElementById('user-input');
const sendButton = document.getElementById('send-button');
const characterImage = document.getElementById('character');

// --- HELPER: Change image ---
function setCharacterEmotion(emotion) {
    console.log("Changing emotion to:", emotion); // Debugging
    // If the emotion does not exist (e.g. typo), use neutral
    const imagePath = EMOTIONS[emotion] || EMOTIONS['neutral'];
    characterImage.src = imagePath;
}

// --- HELPER: Split text into chunks (Chunking) ---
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

// --- HELPER: Click through text (Advance) ---
function advanceText() {
    // If text is currently being typed, do nothing (or implement instant-finish, optional)
    if (isTyping) return;

    // Show next chunk
    if (currentChunkIndex < currentMessageChunks.length - 1) {
        currentChunkIndex++;
        const nextChunk = currentMessageChunks[currentChunkIndex];
        const indicator = (currentChunkIndex < currentMessageChunks.length - 1) ? ' ▼' : '';
        
        typeOutChunk(nextChunk + indicator);
    } else {
        // End of text: re-enable input
        currentMessageChunks = [];
        currentChunkIndex = 0;
        userInput.placeholder = "Type your message...";
        userInput.disabled = false;
        userInput.focus();
        
        // Optional: Go back to neutral expression after speaking?
        // setCharacterEmotion('neutral'); 
    }
}

// --- HELPER: Typing Effect ---
function typeOutChunk(text) {
    isTyping = true;
    chatTextElement.textContent = '';
    let charIndex = 0;
    const typingSpeed = 30; // Speed in ms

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

// --- MAIN FUNCTION: Send message ---
async function sendMessage() {
    // If there is still text left -> advance
    if (currentMessageChunks.length > 0 && !isTyping) {
        advanceText();
        return;
    }
    
    if (isTyping) return; // Block while typing

    const text = userInput.value.trim();
    if (!text) return;

    // 1. UI updates
    userInput.value = '';
    userInput.disabled = true; 
    userInput.placeholder = "Thinking...";
    
    // Kirby is thinking
    setCharacterEmotion('thinking');
    chatTextElement.textContent = "...";

    // 2. Prepare request
    // We send the message + history to the backend
    const payload = {
        message: text,
        history: chatHistory
    };

    try {
        // 3. Fetch to Python backend
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) throw new Error("Netzwerk Fehler");

        const data = await response.json();
        
        // Data from backend: { "response": "Hallo...", "emotion": "happy" }
        const botReply = data.response;
        const botEmotion = data.emotion || 'neutral';

        // 4. Update history (so the bot keeps context)
        chatHistory.push({ role: "user", content: text });
        chatHistory.push({ role: "assistant", content: botReply });

        // 5. Update UI with answer
        setCharacterEmotion(botEmotion);
        
        // Start text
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
    // Initial message
    currentMessageChunks = ["Connection initialized.", "Hello! I am Homie, your financial coach. ▼"];
    currentChunkIndex = -1; 
    advanceText();
};
