/**
 * 🎮 HomeSweetHome - Game Engine
 * Updated: Backend-Lock Fix (Verhindert Entsperren während des Ladens)
 */

const Game = (function() {
    
    // --- KONFIGURATION ---
    const CONFIG = {
        API_URL: 'http://127.0.0.1:8000/chat',
        TYPING_SPEED: 30,
        MAX_CHUNK_LENGTH: 220,
        RETRY_COUNT : 3,           // NEU: Anzahl der Wiederholungsversuche
        RETRY_DELAY : 1000,        // NEU: Wartezeit zwischen den Versuchen (ms)
        EMOTIONS: {
            'neutral': 'images/slimeDefault.png',
            'happy': 'images/slimeHappy.png',
            'sad': 'images/slimeSad.png',
            'thinking': 'images/slimeTalking.png',
            'celebrate': 'images/slimeHappy.png'
        }, 
        TALKING_FRAME_SPEED: 150
    };

    // --- STATE MANAGEMENT ---
    const State = {
        chatHistory: [],
        currentChunks: [],
        chunkIndex: 0,
        isTyping: false,
        canInput: false,
        isWaitingForBackend: false, // NEU: Verhindert Interaktion während des Ladens
        onSequenceComplete: null,
        thinkingAnimationInterval: null, // NEU: Für die "..." Animation
        currentEmotion: 'neutral', 
        talkingIntervalId: null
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

    /* function chunkText(text) {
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
    } */

    function chunkText(text) {
        const chunks = [];
        let currentChunk = '';
        
        // 1. Pre-formatting: Add spaces around newlines so split(' ') catches them
        // This ensures "Word\nWord" becomes ["Word", "\n", "Word"]
        const normalizedText = text.replace(/\n/g, ' \n ');
        const words = normalizedText.split(' ');

        for (const word of words) {
            // FORCE NEW CHUNK on double newline (Paragraph break)
            if (word === '\n' && currentChunk.endsWith('\n')) {
                chunks.push(currentChunk);
                currentChunk = '';
                continue; 
            }
            // 2. Check if adding the next word exceeds the limit
            if ((currentChunk + ' ' + word).length > CONFIG.MAX_CHUNK_LENGTH) {
                chunks.push(currentChunk); // Push what we have
                currentChunk = word === '\n' ? '' : word; // Start new, handle leading newline
            } else {
                // 3. Smart Append: Don't add a space if the word is a newline
                // or if the previous char was a newline.
                let prefix = ' ';
                if (currentChunk === '' || word === '\n' || currentChunk.endsWith('\n')) {
                    prefix = '';
                }
                currentChunk += prefix + word;
            }
        }
        
        if (currentChunk) chunks.push(currentChunk);
        return chunks;
    }

    function typeOut(text, onComplete) {
        startTalkingAnimation(true);

        State.isTyping = true;
        DOM.chatText.textContent = '';
        let charIndex = 0;

        function typeChar() {
            if (!State.isTyping) {
                startTalkingAnimation(false);
                return; 
            }

            if (charIndex < text.length) {
                DOM.chatText.textContent += text.charAt(charIndex);
                charIndex++;
                setTimeout(typeChar, CONFIG.TYPING_SPEED);
            } else {
                State.isTyping = false;
                startTalkingAnimation(false);
                if (onComplete) onComplete();
            }
        }
        typeChar();
    }

    /**
     * Sperrt oder entsperrt die Eingabe.
     * Nutzt pointerEvents: 'none' im gesperrten Zustand, 
     * damit Klicks durchfallen und den Text weiterschalten können.
     */
    function setInputLock(locked) {
        State.canInput = !locked;
        DOM.userInput.disabled = locked;
        DOM.sendButton.disabled = locked;

        if (!locked) {
            DOM.userInput.style.pointerEvents = 'auto'; 
            DOM.userInput.placeholder = "Type your response...";
            DOM.userInput.focus();
            DOM.sendButton.style.opacity = '1.0';
        } else {
            DOM.userInput.style.pointerEvents = 'none'; 
            DOM.userInput.placeholder = "Click to continue...";
            DOM.sendButton.style.opacity = '0.5';
        }
    }

    function setEmotion(emotion) {
        const path = CONFIG.EMOTIONS[emotion] || CONFIG.EMOTIONS['neutral'];
        DOM.character.src = path;
    }

    function startThinkingAnimation() {
        let dotCount = 0;
        State.thinkingAnimationInterval = setInterval(() => {
            dotCount = (dotCount % 3) + 1; // Cycles: 1, 2, 3, 1, 2, 3...
            DOM.chatText.textContent = '.'.repeat(dotCount);
        }, 500); // Change every 500ms
    }

    function stopThinkingAnimation() {
        if (State.thinkingAnimationInterval) {
            clearInterval(State.thinkingAnimationInterval);
            State.thinkingAnimationInterval = null;
        }
    }

    /**
     * Startet/Stoppt die sprechende Animation (Mund auf/zu).
     * @param {boolean} isSpeaking - true, um Animation zu starten, false zum Stoppen.
     */
    function startTalkingAnimation(isSpeaking) {
        // 1. Timer stoppen, falls er läuft
        if (State.talkingIntervalId) {
            clearInterval(State.talkingIntervalId);
            State.talkingIntervalId = null;
        }

        if (isSpeaking) {
            let frameToggle = false;
            State.talkingIntervalId = setInterval(() => {
                frameToggle = !frameToggle;
                
                // 🔑 Swap zwischen 'thinking' (offen) und 'neutral' (geschlossen)
                const nextEmotion = frameToggle ? 'happy' : 'neutral';
                
                // Direkte Zuweisung, um die Haupt-Emotion nicht zu überschreiben
                DOM.character.src = CONFIG.EMOTIONS[nextEmotion];
            }, CONFIG.TALKING_FRAME_SPEED);

        } else {
            // 🔑 Animation gestoppt: Sicherstellen, dass die letzte LLM-Emotion angezeigt wird
            setEmotion(State.currentEmotion);
        }
    }

    /**
     * Setzt die primäre Emotion des Charakters und speichert sie im State.
     */
    function setEmotion(emotion) {
        State.currentEmotion = emotion; // 🔑 Emotion speichern
        const path = CONFIG.EMOTIONS[emotion] || CONFIG.EMOTIONS['neutral'];
        DOM.character.src = path;
    }

    // --- CORE LOGIC ---

    function advance() {
        // Sicherheits-Check: Wenn wir auf das Backend warten, gar nichts tun!
        if (State.isWaitingForBackend) return;

        // 1. Tippen beenden (Vorspulen)
        if (State.isTyping) {
            State.isTyping = false;
            startTalkingAnimation(false);
            const currentText = State.currentChunks[State.chunkIndex];
            const indicator = (State.chunkIndex < State.currentChunks.length - 1) ? ' ▼' : '';
            DOM.chatText.textContent = currentText + indicator;
            return;
        }

        // 2. Nächsten Chunk zeigen
        if (State.chunkIndex < State.currentChunks.length - 1) {
            State.chunkIndex++;
            const nextText = State.currentChunks[State.chunkIndex];
            const indicator = (State.chunkIndex < State.currentChunks.length - 1) ? ' ▼' : '';
            typeOut(nextText + indicator); 
        } else {
            // 3. Ende erreicht -> Sequenz beenden (Input freigeben)
            if (!State.canInput) finishSequence();
        }
    }

    function retreat() {
        // Auch hier: Blockieren, wenn wir auf Backend warten
        if (State.isWaitingForBackend) return;
        if (State.isTyping || State.chunkIndex <= 0) return;

        State.chunkIndex--;
        const prevText = State.currentChunks[State.chunkIndex];
        typeOut(prevText + ' ▼');
    }
    
    function finishSequence() {
        // Doppelte Sicherheit: Nicht entsperren, wenn wir noch warten
        if (State.isWaitingForBackend) return;

        setInputLock(false);
        if (State.onSequenceComplete) {
            const callback = State.onSequenceComplete;
            State.onSequenceComplete = null; 
            callback();
        }
    }

    async function processUserMessage(text) {
        if (!text) return;

        // 1. Status: WARTEN
        State.isWaitingForBackend = true;
        
        setInputLock(true);
        DOM.userInput.value = ''; 
        DOM.userInput.placeholder = "Thinking...";
        setEmotion('thinking');

        DOM.chatText.classList.add('is-thinking');
        startThinkingAnimation();

        const payload = {
            message: text,
            history: State.chatHistory
        };

        // Retry Loop Logik
        let attempts = 0;
        let success = false;
        let responseData = null;

        while (attempts <= CONFIG.RETRY_COUNT && !success) {
            try {
                const response = await fetch(CONFIG.API_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                if (!response.ok) throw new Error(`HTTP Error ${response.status}`);
                
                responseData = await response.json();
                success = true; // Erfolgreich! Schleife beenden.

            } catch (error) {
                attempts++;
                console.warn(`Verbindungsversuch ${attempts} fehlgeschlagen:`, error);
                
                if (attempts <= CONFIG.RETRY_COUNT) {
                    // Wenn noch Versuche übrig sind, kurz warten
                    // Optional: User Feedback im Console Log oder kleine UI Änderung
                    console.log(`Warte ${CONFIG.RETRY_DELAY}ms vor dem nächsten Versuch...`);
                    await wait(CONFIG.RETRY_DELAY);
                } else {
                    // Alle Versuche aufgebraucht -> Endgültiger Fehler
                    console.error("Alle Verbindungsversuche gescheitert.");
                    State.isWaitingForBackend = false;
                    stopThinkingAnimation();
                    DOM.chatText.classList.remove('is-thinking');
                    Game.displaySystemMessage("Error: Could not reach the wizard (Backend offline).", "sad");
                    return; // Abbruch
                }
            }
        }

        // 2. Erfolg verarbeiten (nur wenn success true ist)
        if (success && responseData) {
            State.isWaitingForBackend = false;
            stopThinkingAnimation();
            DOM.chatText.classList.remove('is-thinking');
            
            State.chatHistory.push({ role: "user", content: text });
            State.chatHistory.push({ role: "assistant", content: responseData.response });

            // CHECK FOR REDIRECT
            if (responseData.redirect && responseData.calculation_result) {
                // Parse the result to inject the better message
                let calcResult = JSON.parse(responseData.calculation_result);

                // Inject the LLM's detailed explanation if available
                if (responseData.generated_plan) {
                    calcResult.message = responseData.generated_plan;
                }

                localStorage.setItem('calculationResult', JSON.stringify(calcResult));

                // Redirect IMMEDIATELY, do not type out message
                window.location.href = 'result.html';
            } else {
                Game.displaySystemMessage(responseData.response, responseData.emotion || 'neutral');
            }

        } else {
            State.isWaitingForBackend = false;
            stopThinkingAnimation();
            DOM.chatText.classList.remove('is-thinking'); 
        }
    }

    // --- PUBLIC INTERFACE ---

    return {
        init: function() {
            this.displaySystemMessage(
                "Welcome to Home Sweet Home! Click to start! ▼", 
                "neutral",
                
                // Auto-Start Callback
                () => {
                    const introText = "Bloop! It is lovely to meet you.\n\nI am Homy, a magical little slime created to banish the Boredom Monsters of banking.\n\nUsually, buying a home feels like doing endless homework. Yuck. But here, we treat it like a Grand Quest.\n\nMy job is to be your inventory manager. I will ask you a few questions about your current stats, like your gold stash and your income, and then I will use my magic calculator to generate a map showing you exactly how to conquer the Housing Market Kingdom.\n\nSo, adventurer, let us equip our gear. What is the main mystery you want to solve today?\n\n1. When can I buy my castle?\n2. What kind of fortress or budget can I afford?\n3. How much gold do I need to save monthly?";
                    
                    // Wichtig: Wir müssen das auch in die History pushen, damit die AI später "weiß", dass sie sich vorgestellt hat.
                    State.chatHistory.push({ role: "assistant", content: introText });

                    this.displaySystemMessage(introText, "happy");
                }
            );
            this.setupEventListeners();
        },

        sendMessage: function(text) {
            if (State.isTyping || State.isWaitingForBackend) return; 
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

            // Klick-Handler
            DOM.chatContainer.addEventListener('click', () => {
                // Wenn wir warten: ABBRUCH (Ignorieren)
                if (State.isWaitingForBackend) return;

                if (window.getSelection().toString().length === 0) {
                    advance();
                }
            });

            // Key-Handler
            document.addEventListener('keydown', (e) => {
                if (document.activeElement === DOM.userInput) return;

                // Wenn wir warten: ABBRUCH (Ignorieren)
                if (State.isWaitingForBackend) return;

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