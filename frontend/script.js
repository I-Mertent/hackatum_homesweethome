/**
 * 🎮 HomeSweetHome - Game Engine
 * Updated: Auto-Start nach dem Intro & "Click-to-Finish" Logik.
 */

const Game = (function() {
    
    // --- KONFIGURATION ---
    const CONFIG = {
        API_URL: 'http://127.0.0.1:8000/chat',
        TYPING_SPEED: 30,
        MAX_CHUNK_LENGTH: 220,
        EMOTIONS: {
            'neutral': 'images/slimeDefault.png',
            'happy': 'images/slimeHappy.png',
            'sad': 'images/slimeSad.png',
            'thinking': 'images/slimeTalking.png',
            'celebrate': 'images/slimeHappy.png'
        }
    };

    // --- STATE MANAGEMENT ---
    const State = {
        chatHistory: [],
        currentChunks: [],
        chunkIndex: 0,
        isTyping: false,
        canInput: false,
        onSequenceComplete: null 
    };

    // --- DOM ELEMENTE ---
    const DOM = {
        chatText: document.getElementById('chat-text'),
        userInput: document.getElementById('user-input'),
        sendButton: document.getElementById('send-button'),
        character: document.getElementById('character'),
        chatContainer: document.getElementById('chat-box-container')
    };

    // --- INTERNE HELFER ---

    function chunkText(text) {
        const chunks = [];
        let currentChunk = '';
        const words = text.split(' ');

        for (const word of words) {
            if ((currentChunk + ' ' + word).length > CONFIG.MAX_CHUNK_LENGTH) {
                chunks.push(currentChunk.trim());
                currentChunk = word;
            } else {
                currentChunk += (currentChunk === '' ? '' : ' ') + word;
            }
        }
        if (currentChunk.trim() !== '') chunks.push(currentChunk.trim());
        return chunks;
    }

    function typeOut(text, onComplete) {
        State.isTyping = true;
        DOM.chatText.textContent = '';
        let charIndex = 0;

        function typeChar() {
            if (!State.isTyping) return; 

            if (charIndex < text.length) {
                DOM.chatText.textContent += text.charAt(charIndex);
                charIndex++;
                setTimeout(typeChar, CONFIG.TYPING_SPEED);
            } else {
                State.isTyping = false;
                if (onComplete) onComplete();
            }
        }
        typeChar();
    }

    function setInputLock(locked) {
        State.canInput = !locked;
        DOM.userInput.disabled = locked;
        DOM.sendButton.disabled = locked;

        if (!locked) {
            DOM.userInput.placeholder = "Type your response...";
            DOM.userInput.focus();
            DOM.sendButton.style.opacity = '1.0';
        } else {
            DOM.userInput.placeholder = "Waiting for companion...";
            DOM.sendButton.style.opacity = '0.5';
        }
    }

    function setEmotion(emotion) {
        const path = CONFIG.EMOTIONS[emotion] || CONFIG.EMOTIONS['neutral'];
        DOM.character.src = path;
    }

    // --- CORE LOGIC (Fortschritt & Navigation) ---

    function advance() {
        // 1. Wenn gerade getippt wird -> Sofort beenden (Vorspulen)
        if (State.isTyping) {
            State.isTyping = false;
            const currentText = State.currentChunks[State.chunkIndex];
            const indicator = (State.chunkIndex < State.currentChunks.length - 1) ? ' ▼' : '';
            DOM.chatText.textContent = currentText + indicator;
            return;
        }

        // 2. Wenn noch Text da ist -> Nächsten Chunk zeigen
        if (State.chunkIndex < State.currentChunks.length - 1) {
            State.chunkIndex++;
            const nextText = State.currentChunks[State.chunkIndex];
            const indicator = (State.chunkIndex < State.currentChunks.length - 1) ? ' ▼' : '';
            
            // WICHTIG: Wir rufen hier NICHT mehr finishSequence() auf.
            // Der User sieht den fertigen Text und muss noch EINMAL klicken, 
            // um zu bestätigen, dass er fertig gelesen hat.
            typeOut(nextText + indicator); 
        } else {
            // 3. Ende des Textes erreicht.
            // Erst JETZT, wenn der User auf den fertig getippten letzten Text klickt, geht es weiter.
            if (!State.canInput) finishSequence();
        }
    }

    function retreat() {
        if (State.isTyping || State.chunkIndex <= 0) return;
        State.chunkIndex--;
        const prevText = State.currentChunks[State.chunkIndex];
        typeOut(prevText + ' ▼');
    }
    
    function finishSequence() {
        setInputLock(false);
        // Callback feuern (z.B. Auto-Start Nachricht)
        if (State.onSequenceComplete) {
            const callback = State.onSequenceComplete;
            State.onSequenceComplete = null; 
            callback();
        }
    }

    async function processUserMessage(text) {
        if (!text) return;

        setInputLock(true);
        DOM.userInput.value = ''; 
        
        DOM.userInput.placeholder = "Thinking...";
        DOM.chatText.textContent = "...";
        setEmotion('thinking');

        const payload = {
            message: text,
            history: State.chatHistory
        };

        try {
            const response = await fetch(CONFIG.API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) throw new Error("Backend Error");
            const data = await response.json();

            State.chatHistory.push({ role: "user", content: text });
            State.chatHistory.push({ role: "assistant", content: data.response });

            Game.displaySystemMessage(data.response, data.emotion || 'neutral');

        } catch (error) {
            console.error("Game Error:", error);
            Game.displaySystemMessage("Error: Could not reach the wizard (Backend offline).", "sad");
        }
    }

    // --- PUBLIC INTERFACE ---

    return {
        init: function() {
            // 1. Intro anzeigen
            this.displaySystemMessage(
                "Connection initialized... Hello! I am Homy, your financial coach. Click to start! ▼", 
                "neutral",
                
                // 2. DIESE Funktion wird ausgeführt, wenn der User das Intro fertig gelesen 
                //    und WEITER geklickt hat:
                () => {
                    // Hier simulieren wir, dass der User den Prozess startet
                    this.sendMessage("Hello Homy! I am ready to buy a house.");
                }
            );
            this.setupEventListeners();
        },

        sendMessage: function(text) {
            if (State.isTyping) return; 
            processUserMessage(text);
        },

        displaySystemMessage: function(text, emotion = 'neutral', onFinished = null) {
            setEmotion(emotion);
            State.currentChunks = chunkText(text);
            State.chunkIndex = -1;
            State.onSequenceComplete = onFinished; 
            
            setInputLock(true); 
            advance(); 
        },

        setupEventListeners: function() {
            DOM.sendButton.addEventListener('click', () => {
                const text = DOM.userInput.value.trim();
                if (text) this.sendMessage(text);
            });

            DOM.userInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    const text = DOM.userInput.value.trim();
                    if (text) this.sendMessage(text);
                }
            });

            DOM.chatContainer.addEventListener('click', () => {
                if (window.getSelection().toString().length === 0) {
                    advance();
                }
            });

            document.addEventListener('keydown', (e) => {
                if (document.activeElement === DOM.userInput) return;
                if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === ' ') {
                    e.preventDefault();
                    advance();
                } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    retreat();
                }
            });
        }
    };
})();

// --- START ---
window.onload = function() {
    Game.init();
};