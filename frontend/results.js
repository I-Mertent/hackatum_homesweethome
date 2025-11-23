// results.js

document.addEventListener('DOMContentLoaded', () => {

    // --- 0. Initialize Mermaid ---
    if (window.mermaid) {
        mermaid.initialize({
            startOnLoad: false,
            theme: 'base',
            fontFamily: '"Press Start 2P", monospace'
        });
    }

    // --- 1. Data Retrieval ---
    const resultString = localStorage.getItem('calculationResult');
    const gamePlanString = localStorage.getItem('gamePlan'); 
    
    const chatContainer = document.getElementById('chat-box-container');
    const chatText = document.getElementById('chat-text');

    // Debug Log to verify data presence
    console.log("Loaded Result Data:", resultString ? "Found" : "MISSING");
    console.log("Loaded Game Plan:", gamePlanString ? "Found" : "MISSING");

    // --- 2. Navigation & Scrolling ---
    document.addEventListener('keydown', (e) => {
        if (!chatContainer) return;
        const scrollAmount = 40;
        if (e.key === 'ArrowDown') { e.preventDefault(); chatContainer.scrollTop += scrollAmount; }
        else if (e.key === 'ArrowUp') { e.preventDefault(); chatContainer.scrollTop -= scrollAmount; }
    });

    const backButton = document.getElementById('back-to-chat');
    if (backButton) {
        backButton.addEventListener('click', () => {
            window.location.href = 'index.html';
            // Cleanup
            localStorage.removeItem('calculationResult');
            localStorage.removeItem('gamePlan');
        });
    }

    // --- 3. Populate Quest Log (Chat) ---
    // We do this BEFORE checking for calculation errors, so user sees the plan even if stats fail.
    if (chatText) {
        if (gamePlanString) {
            chatText.innerHTML = gamePlanString.replace(/\n/g, '<br>');
            chatText.innerHTML += '<br><br><span style="color:#888; font-size:0.8em;">(Use Arrow Keys to Scroll)</span>';
        } else {
            chatText.textContent = "No Quest Log found. But check your stats above!";
        }
    }

    // --- 4. Parse & Inject Stats ---
    if (!resultString) {
        console.error("CRITICAL: 'calculationResult' missing from localStorage.");
        // Do NOT overwrite the whole body. Just show error in the panel.
        const panel = document.getElementById('results-panel');
        if (panel) panel.innerHTML = '<h1 class="pixel-font" style="color:red">DATA MISSING</h1><p class="pixel-font">Please return to chat and calculate again.</p>';
        return;
    }

    let result;
    try {
        result = JSON.parse(resultString);
    } catch (e) {
        console.error("JSON Parse Error:", e);
        document.getElementById('results-panel').innerHTML = '<h1 class="pixel-font" style="color:red">DATA ERROR</h1><p class="pixel-font">Corrupted save file.</p>';
        return;
    }

    // Formatters
    const formatCurrency = (val) => Math.round(val).toLocaleString('de-DE') + ' €';
    const formatLabel = (key) => key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());

    // A. Main Result
    const mainResultDiv = document.getElementById('main-result');
    if (mainResultDiv) {
        if (result.success) {
            mainResultDiv.innerHTML = `
                <p class="result-summary pixel-font">${result.message.replace(/ca\. /, '').replace('.', '')}</p>
                <p class="result-unit pixel-font">Final Result: <span class="highlight-value">${result.result_value} ${result.result_unit}</span></p>
            `;
        } else {
            mainResultDiv.innerHTML = `<p class="result-summary pixel-font" style="color:red;">Calculation Failed!</p><p class="result-unit pixel-font">${result.message}</p>`;
        }
    }

    // B. Details List
    const detailsList = document.querySelector('#details-section .pixel-list');
    if (detailsList && result.details) {
        detailsList.innerHTML = '';
        for (const key in result.details) {
            const value = result.details[key];
            const formattedValue = typeof value === 'number' ? formatCurrency(value) : value;
            detailsList.innerHTML += `<li><span class="detail-label">${formatLabel(key)}:</span> <span class="detail-value">${formattedValue}</span></li>`;
        }
    }

    // C. Timeline / Mermaid
    const timelineSection = document.getElementById('timeline-section');
    if (timelineSection) {
        if (result.mermaid_script) {
            timelineSection.innerHTML = '<h2 class="pixel-font">Your Savings Roadmap:</h2>';
            const chartDiv = document.createElement('div');
            chartDiv.className = 'mermaid';
            chartDiv.textContent = result.mermaid_script;
            timelineSection.appendChild(chartDiv);
            if (window.mermaid) {
                try { mermaid.init(undefined, chartDiv); } catch (e) { console.error(e); }
            }
        } else if (result.timeline && result.timeline.length > 0) {
            timelineSection.innerHTML = '<h2 class="pixel-font">Your Savings Timeline:</h2>';
            result.timeline.forEach(point => {
                if (point.month % 12 === 0) {
                    const year = point.month / 12;
                    timelineSection.innerHTML += `<p class="pixel-font">Year ${year}: Equity ${formatCurrency(point.equity)}</p>`;
                }
            });
        } else {
            timelineSection.innerHTML = '<h2 class="pixel-font">Timeline:</h2><p class="pixel-font">No roadmap needed.</p>';
        }
    }

    // D. Character
    const character = document.getElementById('character');
    if (character) character.src = result.success ? 'images/slimeHappy.png' : 'images/slimeSad.png';
});