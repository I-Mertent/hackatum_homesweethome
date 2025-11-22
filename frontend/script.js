// --- CONFIGURATION ---
const API_URL = 'http://127.0.0.1:8000/chat'; // Standard FastAPI address
// ASK TEAMMATE: What is the key name for sending text? (e.g., "message", "prompt", "text")
const INPUT_KEY = 'message'; 
// ASK TEAMMATE: What is the key name for the reply? (e.g., "response", "reply", "answer")
const OUTPUT_KEY = 'response';

let currentMessageChunks = []; // Array to hold the broken-up message segments
let currentChunkIndex = 0;     // Index to track which segment we are currently viewing
let isTyping = false;          // Flag to prevent double-typing or advancing while typing
let canSendInput = false;

// --- ELEMENTS ---
const chatTextElement = document.getElementById('chat-text');
const userInput = document.getElementById('user-input');
const sendButton = document.getElementById('send-button');

/**
 * Breaks a long string into smaller chunks.
 * You may need to adjust the maxChunkLength based on your font size and box width.
 */
function chunkText(text, maxChunkLength = 80) {
    const chunks = [];
    let currentChunk = '';
    
    // Split the text by spaces to avoid cutting words in half
    const words = text.split(' ');

    for (const word of words) {
        // If adding the next word exceeds the limit, push the current chunk and start a new one
        if ((currentChunk + ' ' + word).length > maxChunkLength) {
            chunks.push(currentChunk.trim());
            currentChunk = word; // Start the new chunk with the current word
        } else {
            // Otherwise, append the word
            currentChunk += (currentChunk === '' ? '' : ' ') + word;
        }
    }
    
    // Push the final chunk
    if (currentChunk.trim() !== '') {
        chunks.push(currentChunk.trim());
    }
    return chunks;
}

function advanceText() {
    // 1. If currently typing, finish the message instantly
    if (isTyping) {
        const currentChunk = currentMessageChunks[currentChunkIndex];
        // Remove the indicator if it's the last chunk
        const indicator = (currentChunkIndex < currentMessageChunks.length - 1) ? '▼' : '';
        chatTextElement.textContent = currentChunk + indicator;
        isTyping = false;

        // If finishing typing and it was the last chunk, UNLOCK
        if (currentChunkIndex === currentMessageChunks.length - 1) {
            toggleInput(true); // UNLOCK INPUT
        }
        return;
    }

    // 2. If typing is finished, advance to the next chunk
    if (currentChunkIndex < currentMessageChunks.length - 1) {
        currentChunkIndex++;
        const nextChunk = currentMessageChunks[currentChunkIndex];
        
        // Check if there are more chunks after this one
        const indicator = (currentChunkIndex < currentMessageChunks.length - 1) ? '▼' : '';
        
        chatTextElement.textContent = nextChunk + indicator;
        isTyping = false; 

        if (currentChunkIndex === currentMessageChunks.length - 1) {
             toggleInput(true); // UNLOCK INPUT
        }
    } else {
        // 3. All chunks shown, ready for new user input
        currentMessageChunks = []; // Reset chunks
        currentChunkIndex = 0;
    }
}

// --- MAIN FUNCTIONS ---

async function sendMessage() {
    // If we are currently showing a multi-chunk LLM message, 
    // hitting Enter/Send should advance it, not send a new message.
    if (currentMessageChunks.length > 0) {
        advanceText();
        return; 
    }

    if (!canSendInput) {
        // If the LLM message is partially displayed, advance it
        if (currentMessageChunks.length > 0) {
            advanceText();
        }
        return; 
    }

    // --- Original send logic follows if no chunks are waiting to be advanced ---
    const userMessage = userInput.value.trim();
    if (!userMessage) return;

    toggleInput(false);

    userInput.value = ''; 
    
    // ... (rest of your fetch/try-catch logic remains here) ...
    
    // When the LLM reply is received:
    startTypingEffect(botReply);
}

// --- EVENT LISTENERS (No change needed here, they just call the updated sendMessage) ---
sendButton.addEventListener('click', sendMessage);

userInput.addEventListener('keypress', function(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        sendMessage();
    }
});

function startTypingEffect(message) {
    toggleInput(false);
    currentMessageChunks = chunkText(message);
    currentChunkIndex = 0;
    
    // If there are multiple chunks, add a visual indicator like "▼"
    const firstChunk = currentMessageChunks[0] + (currentMessageChunks.length > 1 ? '▼' : '');
    
    // Reset the flag
    isTyping = true;
    
    chatTextElement.textContent = ''; 
    let charIndex = 0;
    const typingSpeed = 40;

    function typeChar() {
        if (charIndex < firstChunk.length) {
            chatTextElement.textContent += firstChunk.charAt(charIndex);
            charIndex++;
            setTimeout(typeChar, typingSpeed);
        } else {
            isTyping = false; // Typing is complete!
            if(currentMessageChunks.length === 1) {
                toggleInput(true);
            }
        }
    }
    typeChar();
}

// --- EVENT LISTENERS ---

sendButton.addEventListener('click', sendMessage);

userInput.addEventListener('keypress', function(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        sendMessage();
    }
});

// Start with a welcome message
window.onload = function() {
    startTypingEffect("Connection initialized. Say hello!");
    userInput.focus();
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