// results.js

document.addEventListener('DOMContentLoaded', () => {

    // 0. Initialize Mermaid (Standard Config)
    if (window.mermaid) {
        mermaid.initialize({
            startOnLoad: false,
            theme: 'base', // We override colors via the Python script
            fontFamily: '"Press Start 2P", monospace'
        });
    }

    // 1. Get the raw JSON string from localStorage
    const resultString = localStorage.getItem('calculationResult');

    const backButton = document.getElementById('back-to-chat');
    if (backButton) {
        backButton.addEventListener('click', () => {
            window.location.href = 'index.html';
            localStorage.removeItem('calculationResult');
        });
    }

    if (!resultString) {
        document.getElementById('results-panel').innerHTML = '<h1 class="pixel-font" style="color:red">ERROR!</h1><p class="pixel-font">No result data found. Please start a new adventure.</p>';
        return;
    }

    // 2. Parse the complex JSON object
    const result = JSON.parse(resultString);

    const formatCurrency = (value) => {
        return Math.round(value).toLocaleString('de-DE') + ' €';
    };

    const formatLabel = (key) => {
        return key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    };

    // --- Inject Main Result ---
    const mainResultDiv = document.getElementById('main-result');
    if (mainResultDiv) {
        if (result.success) {
            mainResultDiv.innerHTML = `
                <p class="result-summary pixel-font">
                    ${result.message.replace(/ca\. /, '').replace('.', '')}
                </p>
                <p class="result-unit pixel-font">
                    Final Result: <span class="highlight-value">${result.result_value} ${result.result_unit}</span>
                </p>
            `;

            // UPDATE CHAT BUBBLE WITH MESSAGE
            const chatText = document.getElementById('chat-text');
            if (chatText) {
                chatText.textContent = result.message;
            }

        } else {
            mainResultDiv.innerHTML = `<p class="result-summary pixel-font" style="color:red;">Calculation Failed!</p><p class="result-unit pixel-font">${result.message}</p>`;

            // UPDATE CHAT BUBBLE WITH ERROR
            const chatText = document.getElementById('chat-text');
            if (chatText) {
                chatText.textContent = result.message;
            }
        }
    }

    // --- Inject Details Section ---
    const detailsList = document.querySelector('#details-section .pixel-list');
    if (detailsList && result.details) {
        detailsList.innerHTML = '';
        for (const key in result.details) {
            const value = result.details[key];
            const formattedValue = typeof value === 'number' ? formatCurrency(value) : value;

            detailsList.innerHTML += `
                <li>
                    <span class="detail-label">${formatLabel(key)}:</span> 
                    <span class="detail-value">${formattedValue}</span>
                </li>
            `;
        }
    }

    // --- Inject Timeline Section (MERMAID GANTT UPDATE) ---
    const timelineSection = document.getElementById('timeline-section');

    if (timelineSection) {
        // Option A: The backend provided a Mermaid Gantt Script
        if (result.mermaid_script) {
            timelineSection.innerHTML = '<h2 class="pixel-font">Your Savings Roadmap:</h2>';

            // Create the container div with the 'mermaid' class
            const chartDiv = document.createElement('div');
            chartDiv.className = 'mermaid';
            chartDiv.textContent = result.mermaid_script; // Inject the raw string code

            timelineSection.appendChild(chartDiv);

            // Trigger Mermaid to render this new specific element
            if (window.mermaid) {
                try {
                    mermaid.init(undefined, chartDiv);
                } catch (e) {
                    console.error("Mermaid Render Error:", e);
                    timelineSection.innerHTML += '<p class="pixel-font" style="color:red">Error drawing map.</p>';
                }
            }

            // Option B: Fallback to old text list if no script exists
        } else if (result.timeline && result.timeline.length > 0) {
            timelineSection.innerHTML = '<h2 class="pixel-font">Your Savings Timeline:</h2>';
            result.timeline.forEach(point => {
                if (point.month % 12 === 0) {
                    const year = point.month / 12;
                    timelineSection.innerHTML += `<p class="pixel-font">Year ${year}: Equity ${formatCurrency(point.equity)}</p>`;
                }
            });

            // Option C: No data
        } else {
            timelineSection.innerHTML = '<h2 class="pixel-font">Timeline:</h2><p class="pixel-font">No specific roadmap needed for this mode.</p>';
        }
    }

    // --- Final Character Emotion ---
    const character = document.getElementById('result-character');
    if (character) {
        if (result.success) {
            character.src = './images/slimeHappy.png';
        } else {
            character.src = './images/slimeSad.png';
        }
    }
});