/**
 * 🎮 HomeSweetHome - Single Page Engine
 * Fix: Cleaned up Results Page (Chart only) & Mermaid Syntax Sanitizer
 */

const Game = (function() {
    
    const CONFIG = {
        API_URL: 'http://127.0.0.1:8000/chat',
        TYPING_SPEED: 25, 
        MAX_CHUNK_LENGTH: 350,
        RETRY_COUNT : 3,
        RETRY_DELAY : 1000,
        EMOTIONS: {
            'neutral': 'images/slimeDefault.png',
            'happy': 'images/slimeHappy.png',
            'sad': 'images/slimeSad.png',
            'thinking': 'images/slimeTalking.png',
            'celebrate': 'images/slimeHappy.png'
        }, 
        TALKING_FRAME_SPEED: 150
    };

    const State = {
        chatHistory: [],
        currentChunks: [],
        chunkIndex: 0,
        isTyping: false,
        canInput: false,
        isWaitingForBackend: false,
        onSequenceComplete: null,
        thinkingAnimationInterval: null,
        currentEmotion: 'neutral', 
        talkingIntervalId: null,
        inResultsMode: false
    };

    const DOM = {
        chatText: document.getElementById('chat-text'),
        chatBox: document.getElementById('chat-box'), 
        userInput: document.getElementById('user-input'),
        inputArea: document.getElementById('user-input-area'),
        sendButton: document.getElementById('send-button'),
        character: document.getElementById('character'),
        chatContainer: document.getElementById('chat-box-container'),
        resultsPanel: document.getElementById('results-panel')
    };

    // --- API SERVICE ---
    const ApiService = {
        async sendMessage(message, history) {
            const payload = { message, history };
            try {
                const response = await fetch(CONFIG.API_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return await response.json();
            } catch (error) {
                console.error("API Error:", error);
                throw error;
            }
        }
    };

    // --- HELPERS ---

    function chunkText(text) {
        if (!text) return ["..."];
        const words = text.split(' ');
        const chunks = [];
        let currentChunk = '';

        words.forEach(word => {
            if (word.includes('\n')) {
                const parts = word.split('\n');
                parts.forEach((part, index) => {
                    if ((currentChunk + part).length > CONFIG.MAX_CHUNK_LENGTH) {
                        chunks.push(currentChunk);
                        currentChunk = part;
                    } else {
                        currentChunk += (currentChunk ? ' ' : '') + part;
                    }
                    if (index < parts.length - 1) {
                        chunks.push(currentChunk);
                        currentChunk = '';
                    }
                });
                return;
            }
            if ((currentChunk + ' ' + word).length > CONFIG.MAX_CHUNK_LENGTH) {
                chunks.push(currentChunk);
                currentChunk = word;
            } else {
                currentChunk += (currentChunk ? ' ' : '') + word;
            }
        });
        
        if (currentChunk) chunks.push(currentChunk);
        return chunks;
    }

    function typeOut(text, onComplete) {
        State.isTyping = true;
        startTalkingAnimation(true);
        DOM.chatText.textContent = '';
        let charIndex = 0;
        function typeChar() {
            if (!State.isTyping) { startTalkingAnimation(false); return; }
            if (charIndex < text.length) {
                DOM.chatText.textContent += text.charAt(charIndex);
                charIndex++;
                if (DOM.chatBox) DOM.chatBox.scrollTop = DOM.chatBox.scrollHeight;
                setTimeout(typeChar, CONFIG.TYPING_SPEED);
            } else {
                State.isTyping = false;
                startTalkingAnimation(false);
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
            DOM.userInput.style.pointerEvents = 'auto'; 
            DOM.userInput.placeholder = "Type your message...";
            DOM.userInput.focus();
            DOM.sendButton.style.opacity = '1.0';
        } else {
            DOM.userInput.style.pointerEvents = 'none'; 
            DOM.userInput.placeholder = "Click to continue...";
            DOM.sendButton.style.opacity = '0.5';
        }
    }

    // --- ANIMATION LOGIC ---

    function startThinkingAnimation() {
        stopThinkingAnimation(); 
        let dotCount = 0;
        State.thinkingAnimationInterval = setInterval(() => {
            dotCount = (dotCount % 3) + 1; 
            DOM.chatText.textContent = '.'.repeat(dotCount);
        }, 500);
    }

    function stopThinkingAnimation() {
        if (State.thinkingAnimationInterval) { clearInterval(State.thinkingAnimationInterval); State.thinkingAnimationInterval = null; }
    }

    function startTalkingAnimation(isSpeaking) {
        if (State.talkingIntervalId) { clearInterval(State.talkingIntervalId); State.talkingIntervalId = null; }
        if (isSpeaking) {
            let frameToggle = false;
            State.talkingIntervalId = setInterval(() => {
                frameToggle = !frameToggle;
                DOM.character.src = frameToggle ? CONFIG.EMOTIONS['thinking'] : CONFIG.EMOTIONS['happy'];
            }, CONFIG.TALKING_FRAME_SPEED);
        } else {
            setEmotion(State.currentEmotion);
        }
    }

    function setEmotion(emotion) {
        State.currentEmotion = emotion || 'neutral';
        const path = CONFIG.EMOTIONS[State.currentEmotion] || CONFIG.EMOTIONS['neutral'];
        DOM.character.src = path;
    }

    // --- CORE LOGIC ---

    function advance() {
        if (State.isWaitingForBackend) return;
        if (State.isTyping) {
            State.isTyping = false;
            startTalkingAnimation(false);
            const currentText = State.currentChunks[State.chunkIndex];
            const isLast = State.chunkIndex === State.currentChunks.length - 1;
            DOM.chatText.textContent = currentText + (isLast ? '' : ' ▼');
            if (DOM.chatBox) DOM.chatBox.scrollTop = DOM.chatBox.scrollHeight; 
            return;
        }
        if (State.chunkIndex < State.currentChunks.length - 1) {
            State.chunkIndex++;
            typeOut(State.currentChunks[State.chunkIndex] + (State.chunkIndex < State.currentChunks.length - 1 ? ' ▼' : '')); 
        } else {
            if (!State.canInput) finishSequence();
        }
    }

    function finishSequence() {
        if (State.isWaitingForBackend) return;
        setInputLock(false);
        if (State.onSequenceComplete) {
            const cb = State.onSequenceComplete;
            State.onSequenceComplete = null; 
            cb();
        }
    }

    async function processUserMessage(text) {
        if (!text || State.isWaitingForBackend) return;
        State.isTyping = false;
        stopThinkingAnimation();
        startTalkingAnimation(false);

        State.isWaitingForBackend = true;
        setInputLock(true);
        DOM.userInput.value = ''; 
        DOM.userInput.placeholder = "Thinking...";
        setEmotion('thinking');
        DOM.chatText.textContent = "...";
        startThinkingAnimation();

        let responseData = null;

        try {
            let attempts = 0;
            while (attempts <= CONFIG.RETRY_COUNT && !responseData) {
                try {
                    responseData = await ApiService.sendMessage(text, State.chatHistory);
                } catch (e) {
                    attempts++;
                    if (attempts > CONFIG.RETRY_COUNT) throw e;
                    await new Promise(r => setTimeout(r, CONFIG.RETRY_DELAY));
                }
            }
        } catch (err) {
            console.error("Final Network Failure:", err);
            State.isWaitingForBackend = false;
            stopThinkingAnimation();
            DOM.chatText.textContent = "Connection lost. Click to try again.";
            setEmotion('sad');
            setInputLock(false);
            return; 
        }

        try {
            State.isWaitingForBackend = false;
            stopThinkingAnimation();

            State.chatHistory.push({ role: "user", content: text });

            if (responseData.tool_executed && responseData.tool_result) {
                const callId = "call_" + Date.now(); 
                State.chatHistory.push({ role: "assistant", content: null, tool_calls: [{ id: callId, type: "function", function: { name: responseData.tool_executed, arguments: "{}" } }] });
                State.chatHistory.push({ role: "tool", tool_call_id: callId, content: responseData.tool_result });
            }

            State.chatHistory.push({ role: "assistant", content: responseData.response });

            if (responseData.redirect && responseData.calculation_result) {
                setEmotion('celebrate');
                DOM.chatText.textContent = responseData.response; 
                setTimeout(() => {
                    switchToResultsMode(
                        responseData.calculation_result, 
                        responseData.game_plan, 
                        responseData.mermaid_script
                    );
                }, 1500);
                return;
            }

            setEmotion(responseData.emotion);
            State.currentChunks = chunkText(responseData.response);
            State.chunkIndex = 0;
            typeOut(State.currentChunks[0] + (State.currentChunks.length > 1 ? ' ▼' : ''));

        } catch (uiErr) {
            console.error("UI Update Error:", uiErr);
            State.isWaitingForBackend = false;
            setInputLock(false);
            if (responseData && responseData.response) {
                DOM.chatText.textContent = responseData.response;
            }
        }
    }

    // --- RESULT VIEW LOGIC ---
    
    async function switchToResultsMode(jsonResult, gamePlanText, mermaidScript) {
        State.inResultsMode = true;
        DOM.inputArea.style.display = 'none';
        DOM.resultsPanel.style.display = 'flex'; 
        
        // Scroll Chat to Top
        DOM.chatBox.scrollTop = 0;

        // 1. Show Quest Log (Plan)
        DOM.chatText.innerHTML = (gamePlanText || "Analysis Complete.").replace(/\n/g, '<br>');
        DOM.chatText.innerHTML += '<br><br><span style="color:#888; font-size:0.8em;">(Use Arrow Keys to Scroll)</span>';
        
        // 2. Parse Results just for Emotion Check
        let result;
        try { result = JSON.parse(jsonResult); } catch(e) { console.error(e); return; }

        const isSuccess = (result.success !== false); 
        if (isSuccess) setEmotion('happy'); else setEmotion('sad');

        // --- CLEANUP: REMOVED OLD STATS DISPLAY ---
        // We clear the old containers so they don't show text
        const mainResultDiv = document.getElementById('main-result');
        if (mainResultDiv) mainResultDiv.innerHTML = ''; 

        const detailsList = document.querySelector('#details-section .pixel-list');
        if (detailsList) {
            detailsList.innerHTML = '';
            // Hide the section header if we want it completely clean, 
            // or leave it blank. Let's hide the parent div for max cleanliness.
            const detailsSection = document.getElementById('details-section');
            if(detailsSection) detailsSection.style.display = 'none';
        }

        // 3. GANTT CHART (The Star of the Show)
        const timelineSection = document.getElementById('timeline-section');
        if (timelineSection) {
            timelineSection.innerHTML = ''; // Clear previous

            if (mermaidScript) {
                console.log("Mermaid script received. Rendering...");
                timelineSection.innerHTML = '<h2 class="pixel-font" style="text-align:center;">Your Roadmap</h2>';
                
                // SANITIZE: Remove markdown code blocks if LLM added them
                let cleanCode = mermaidScript.replace(/```mermaid/g, '').replace(/```/g, '').trim();

                const chartDiv = document.createElement('div');
                chartDiv.className = 'mermaid';
                chartDiv.textContent = cleanCode; 
                timelineSection.appendChild(chartDiv);
                
                if (window.mermaid) {
                    try {
                        await mermaid.run({ nodes: [chartDiv] });
                    } catch (e) {
                        console.error("Mermaid Render Error:", e);
                        timelineSection.innerHTML += `<p class="pixel-font" style="color:red; font-size:10px;">Map corrupted. Raw: ${cleanCode.substring(0,20)}...</p>`;
                    }
                }
            } else {
                timelineSection.innerHTML = '<p class="pixel-font">No map data found.</p>';
            }
        }
    }

    // --- INIT ---

    return {
        init: function() {
            if (window.mermaid) {
                mermaid.initialize({ startOnLoad: false, theme: 'base', fontFamily: '"Press Start 2P", monospace' });
            }

            this.displaySystemMessage("Welcome to Home Sweet Home! Click to start! ▼", "neutral", () => {
                const introText = "Bloop! I am Homy. Let's plan your future castle!\n\n1. When can I buy?\n2. What is my budget?\n3. How much to save?";
                State.chatHistory.push({ role: "assistant", content: introText });
                this.displaySystemMessage(introText, "happy");
            });
            
            DOM.sendButton.addEventListener('click', () => { const t = DOM.userInput.value.trim(); if(t) processUserMessage(t); });
            DOM.userInput.addEventListener('keypress', (e) => { if(e.key === 'Enter') { e.preventDefault(); const t = DOM.userInput.value.trim(); if(t) processUserMessage(t); }});
            
            DOM.chatContainer.addEventListener('click', () => { 
                if(!State.isWaitingForBackend && !State.inResultsMode) advance(); 
            });
            
            document.addEventListener('keydown', (e) => {
                if (State.inResultsMode) {
                    const box = DOM.chatBox; 
                    const amount = 40;
                    if (e.key === 'ArrowDown') { e.preventDefault(); box.scrollTop += amount; }
                    else if (e.key === 'ArrowUp') { e.preventDefault(); box.scrollTop -= amount; }
                    return;
                }
                if ((e.key === ' ' || e.key === 'ArrowRight') && !State.isWaitingForBackend && document.activeElement !== DOM.userInput) {
                    advance();
                }
            });
        },
        displaySystemMessage: function(text, emotion, cb) {
            setEmotion(emotion);
            State.currentChunks = chunkText(text);
            State.chunkIndex = -1;
            State.onSequenceComplete = cb;
            setInputLock(true);
            advance();
        }
    };
})();

window.onload = Game.init.bind(Game);