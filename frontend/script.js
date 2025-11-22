// --- CONFIGURATION ---
const API_URL = 'http://127.0.0.1:8000/chat';

// Image mapping: which word from the backend belongs to which image?
const EMOTIONS = {
    'neutral': './images/slimeDefault.png',
    'happy': './images/slimeHappy.png',
    'sad': './images/slimeSad.png',
    'thinking': './images/slimeTalking.png',
    'celebrate': './images/slimeHappy.png'
};

// State Variables
let chatHistory = [];          // Stores the conversation history for the backend
let currentMessageChunks = []; // For the typing effect
let currentChunkIndex = 0;     
let isTyping = false;
let canSendInput = false;        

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
function chunkText(text, maxChunkLength = 220) {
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
    // If text is currently being typed, finish it instantly (UX Improvement)
    if (isTyping) {
        // Find the current chunk text (including the indicator)
        const currentChunk = currentMessageChunks[currentChunkIndex];
        const indicator = (currentChunkIndex < currentMessageChunks.length - 1) ? ' ▼' : '';
        chatTextElement.textContent = currentChunk + indicator;
        isTyping = false;
        // If finishing typing and this was the final chunk, UNLOCK
        if (currentChunkIndex === currentMessageChunks.length - 1) {
             toggleInput(true); // 🔑 UNLOCK INPUT
        }
        return; 
    }

    // Show next chunk
    if (currentChunkIndex < currentMessageChunks.length - 1) {
        currentChunkIndex++;
        const nextChunk = currentMessageChunks[currentChunkIndex];
        const indicator = (currentChunkIndex < currentMessageChunks.length - 1) ? ' ▼' : '';
        
        const isFinalChunk = (currentChunkIndex === currentMessageChunks.length - 1);

        // Type the chunk, and if it's the final chunk, use the callback to UNLOCK
        typeOutChunk(nextChunk + indicator, () => {
             if (isFinalChunk) {
                toggleInput(true); // 🔑 UNLOCK INPUT
            }
        });
    } else {
        // End of text: Already handled by the callback in the IF block above.
        // We only reset the state variables here.
        currentMessageChunks = [];
        currentChunkIndex = 0;
        
        // Ensure the placeholder is correct if no unlock happened
        if (!canSendInput) {
            userInput.placeholder = "Type your response...";
        }
    }
}

// --- HELPER: Typing Effect ---
// The 'onComplete' function runs AFTER the chunk has finished typing
function typeOutChunk(text, onComplete = () => {}) {
    isTyping = true;
    chatTextElement.textContent = '';
    let charIndex = 0;
    const typingSpeed = 30;

    function typeChar() {
        if (charIndex < text.length) {
            chatTextElement.textContent += text.charAt(charIndex);
            charIndex++;
            setTimeout(typeChar, typingSpeed);
        } else {
            // Typing is finished
            isTyping = false;
            onComplete(); // 🔑 Execute the callback function here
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

    if (!canSendInput) {
        // If the LLM message is partially displayed, advance it
        if (currentMessageChunks.length > 0) {
            advanceText();
        }
        return; 
    }

    const text = userInput.value.trim();
    if (!text) return;

    toggleInput(false);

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
    toggleInput(false);
    setCharacterEmotion('neutral');
    // Initial message
    currentMessageChunks = ["Connection initialized.", "Hello! I am Homie, your financial coach. ▼"];
    currentChunkIndex = -1; 
    advanceText();
};

// Input lock
function toggleInput(enabled) {
    canSendInput = enabled;
    userInput.disabled = !enabled;
    sendButton.disabled = !enabled;
    
    // Optional visual change
    if (enabled) {
        userInput.placeholder = "Type your response...";
        userInput.focus();
        sendButton.style.opacity = '1.0';
    } else {
        userInput.placeholder = "Waiting for companion...";
        sendButton.style.opacity = '0.5';
    }
}
