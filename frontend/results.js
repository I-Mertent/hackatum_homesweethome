// results.js

document.addEventListener('DOMContentLoaded', () => {
    // 1. Get the raw JSON string from localStorage
    const resultString = localStorage.getItem('calculationResult');

    const backButton = document.getElementById('back-to-chat');
    if (backButton) {
        // Link back to the main chat page (assuming index.html is the main page)
        backButton.addEventListener('click', () => {
            window.location.href = 'index.html'; 
            localStorage.removeItem('calculationResult'); // Clear data for next run
        });
    }
    
    if (!resultString) {
        document.getElementById('results-panel').innerHTML = '<h1 class="pixel-font" style="color:red">ERROR!</h1><p class="pixel-font">No result data found. Please start a new adventure.</p>';
        return;
    }

    // 2. Parse the complex JSON object
    const result = JSON.parse(resultString);
    
    // Helper function for cleaner currency display
    const formatCurrency = (value) => {
        return Math.round(value).toLocaleString('de-DE') + ' €';
    };

    // Helper function for cleaner name display (e.g., 'max_loan' -> 'Max Loan')
    const formatLabel = (key) => {
        return key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    };

    // --- Inject Main Result (The Big Number) ---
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
        } else {
             mainResultDiv.innerHTML = `<p class="result-summary pixel-font" style="color:red;">Calculation Failed!</p><p class="result-unit pixel-font">${result.message}</p>`;
        }
    }

    // --- Inject Details Section ---
    const detailsList = document.querySelector('#details-section .pixel-list');
    if (detailsList && result.details) {
        detailsList.innerHTML = ''; 
        // Iterate over the key-value pairs in the 'details' dictionary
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

    // --- Inject Timeline Section ---
    const timelineSection = document.getElementById('timeline-section');
    if (timelineSection && result.timeline && result.timeline.length > 0) {
        timelineSection.innerHTML = '<h2 class="pixel-font">Your Savings Timeline:</h2>';
        // Display timeline points (e.g., every 12 months)
        result.timeline.forEach(point => {
            if (point.month % 12 === 0) {
                 const year = point.month / 12;
                 timelineSection.innerHTML += `<p class="pixel-font">Year ${year}: Equity ${formatCurrency(point.equity)}</p>`;
            }
        });
    } else if (timelineSection) {
         timelineSection.innerHTML = '<h2 class="pixel-font">Timeline:</h2><p class="pixel-font">No long-term simulation needed for this mode.</p>';
    }

    // --- Final Character Emotion (Optional: React to result success) ---
    const character = document.getElementById('result-character');
    if (character) {
        if (result.success) {
            character.src = './images/slimeHappy.png';
        } else {
            character.src = './images/slimeSad.png';
        }
    }
});