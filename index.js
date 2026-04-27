// ==========================================
// 1. GLOBAL STATE
// ==========================================
let backendData = null;

// ==========================================
// 2. TAB SWITCHING LOGIC
// ==========================================
function switchTab(tabId, clickedButton) {
    const contents = document.querySelectorAll('.tab-content');
    contents.forEach(content => {
        content.classList.remove('tab-active');
        content.classList.add('tab-hidden');
    });

    const buttons = document.querySelectorAll('.main-tab-btn');
    buttons.forEach(btn => btn.classList.remove('active'));

    document.getElementById(tabId).classList.remove('tab-hidden');
    document.getElementById(tabId).classList.add('tab-active');
    clickedButton.classList.add('active');
}

// ==========================================
// 3. FILE UPLOAD LOGIC
// ==========================================
async function uploadFile() {
    const fileInput = document.getElementById('fileInput');
    const statusText = document.getElementById('uploadStatus');

    if (fileInput.files.length === 0) return;

    statusText.innerText = "Uploading & Analyzing Data... ⏳";
    statusText.style.color = "#ff7c00"; 

    const formData = new FormData();
    formData.append("file", fileInput.files[0]);

    try {
        const response = await fetch("https://altamash007-ai-compare-files-screener.hf.space/api/upload", {
            method: "POST",
            body: formData
        });

        if (!response.ok) throw new Error("Upload failed");

        backendData = await response.json();
        
        statusText.innerText = "✅ Upload Successful!";
        statusText.style.color = "green";
        
        document.getElementById('fileInfo').style.display = 'block';
        document.getElementById('activeFileName').innerText = backendData.file_path;

        populateDashboard();

    } catch (error) {
        statusText.innerText = "❌ Connection failed. Is FastAPI running?";
        statusText.style.color = "red";
        console.error(error);
    }
}

// ==========================================
// 4. POPULATE UI LOGIC
// ==========================================
function populateDashboard() {
    document.getElementById('health-content').innerHTML = marked.parse(backendData.health_report);
    document.getElementById('preview-content').innerHTML = buildHTMLTable(backendData.preview);
    document.getElementById('stats-content').innerHTML = buildHTMLTable(backendData.statistics);

    populateDropdowns();
    
    const vizButton = document.querySelectorAll('.main-tab-btn')[0];
    switchTab('visualization', vizButton);
}

function populateDropdowns() {
    const xSelect = document.getElementById('x-axis');
    const ySelect = document.getElementById('y-axis');
    const colorSelect = document.getElementById('color-axis');
    const targetSelect = document.getElementById('target-var');
    const featureContainer = document.getElementById('feature-checkboxes');
    
    xSelect.innerHTML = '<option value="">-- Select --</option>';
    ySelect.innerHTML = '<option value="">-- Select --</option>';
    colorSelect.innerHTML = '<option value="">None</option>';
    targetSelect.innerHTML = '<option value="">-- Select Target --</option>';
    featureContainer.innerHTML = ''; // Clear checkboxes
    
    backendData.columns.forEach(col => {
        // Visualization Dropdowns
        xSelect.innerHTML += `<option value="${col}">${col}</option>`;
        ySelect.innerHTML += `<option value="${col}">${col}</option>`;
        colorSelect.innerHTML += `<option value="${col}">${col}</option>`;
        
        // Modeling: Target Dropdown
        targetSelect.innerHTML += `<option value="${col}">${col}</option>`;
        
        // Modeling: Feature Checkboxes
        const label = document.createElement('label');
        label.className = 'feature-pill';
        label.innerHTML = `<input type="checkbox" class="feature-cb" value="${col}" checked> ${col}`;
        featureContainer.appendChild(label);
    });

    document.getElementById('sidebar-controls').style.display = 'block';
    document.getElementById('viz-placeholder').innerText = `Data loaded! Select columns to visualize.`;
}


// ==========================================
// 5. MODELING TAB LOGIC
// ==========================================
// Check/Uncheck all features
function toggleAllFeatures() {
    const isChecked = document.getElementById('select-all-features').checked;
    const checkboxes = document.querySelectorAll('.feature-cb');
    checkboxes.forEach(cb => cb.checked = isChecked);
}

// Automatically uncheck the target variable from features list so we don't cheat the ML model!
function autoUncheckTarget() {
    const target = document.getElementById('target-var').value;
    document.querySelectorAll('.feature-cb').forEach(cb => {
        // Turn off checkbox if it matches the target, otherwise check it
        if(cb.value === target) cb.checked = false;
        else cb.checked = true;
    });
    // Ensure "Select All" reflects reality
    document.getElementById('select-all-features').checked = false;
}

// Update the text from Classification to Regression based on dropdown
function updateTaskType() {
    const select = document.getElementById('model-select');
    const groupLabel = select.options[select.selectedIndex].parentNode.label;
    document.getElementById('task-type-text').innerHTML = `Task Type: <span style="font-weight: normal;">${groupLabel}</span>`;
}

// Submit training request to Python backend
async function trainModel() {
    const target = document.getElementById('target-var').value;
    const model = document.getElementById('model-select').value;
    
    if (!target) return alert("⚠️ Please select a Target Variable.");
    
    const selectedFeatures = [];
    document.querySelectorAll('.feature-cb:checked').forEach(cb => {
        selectedFeatures.push(cb.value);
    });

    if (selectedFeatures.length === 0) return alert("⚠️ Please select at least one feature.");

    const trainBtn = document.getElementById('train-btn');
    trainBtn.innerText = "Training Model... ⏳";
    
    const requestBody = {
        file_path: backendData.file_path,
        target_column: target,
        feature_column: selectedFeatures,
        selected_model: model
    };

    try {
        const response = await fetch("https://altamash007-ai-compare-files-screener.hf.space/api/train", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || "Training failed");
        }

        const data = await response.json();
        
        // Show the results box and render the markdown
        const resultsContainer = document.getElementById('modeling-results-container');
        resultsContainer.style.display = 'block';
        document.getElementById('modeling-results').innerHTML = marked.parse(data.results_markdown);

    } catch (error) {
        alert("❌ Error: " + error.message);
    } finally {
        trainBtn.innerText = "Train Model";
    }
}


// ==========================================
// 6. GENERATE PLOTLY CHART
// ==========================================
// ==========================================
// 6. GENERATE SEABORN/MATPLOTLIB CHART
// ==========================================
async function generateVisualization() {
    if (!backendData) return alert("Please upload a file first!");

    const chartType = document.querySelector('input[name="chartType"]:checked').value;
    const xCol = document.getElementById('x-axis').value;
    const yCol = document.getElementById('y-axis').value;
    const colorCol = document.getElementById('color-axis').value;

    if (!xCol && chartType !== "correlation_heatmap") {
        return alert("⚠️ Please select an X-Axis column.");
    }

    const requestBody = {
        file_path: backendData.file_path,
        chart_type: chartType,
        x_column: xCol || "None", 
        y_column: yCol || null,
        color_column: colorCol || null,
        missing_value: document.getElementById('missing-method').value,
        duplicates_column: document.getElementById('dup-method').value,
        outlier_method: document.getElementById('outlier-method').value,
        z_score_threshold: 3.0
    };

    const placeholder = document.getElementById('viz-placeholder');
    const warningBox = document.getElementById('viz-warnings');
    
    placeholder.innerText = "Drawing chart... ⏳";
    placeholder.style.display = 'block';
    warningBox.style.display = 'none'; 
    document.getElementById('plotly-chart').innerHTML = '';

    try {
        const response = await fetch("https://altamash007-ai-compare-files-screener.hf.space/api/visualize", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const err = await response.json();
            const err_message = typeof err.detail === 'object' ? JSON.stringify(err.detail, null, 2) : err.detail;
            throw new Error(err_message || "Visualization failed");
        }

        const data = await response.json();
        
        // --- NEW SEABORN IMAGE INJECTION (With inline CSS) ---
        placeholder.style.display = 'none';
        document.getElementById('plotly-chart').innerHTML = `<img src="data:image/png;base64,${data.chart_data}" alt="Generated Chart" style="max-width: 100%; height: auto; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">`;

        if (data.warnings && data.warnings.length > 0) {
            warningBox.style.display = 'block';
            warningBox.innerHTML = "<strong>⚠️ Data Cleaning Notice:</strong><br>" + data.warnings.join("<br>");
        }

    } catch (error) {
        alert("❌ Error: " + error.message);
        placeholder.innerText = "Failed to draw chart.";
        placeholder.style.display = 'block';
    }
}


// ==========================================
// 7. HELPER: JSON to HTML Table
// ==========================================
function buildHTMLTable(jsonArray) {
    if (!jsonArray || jsonArray.length === 0) return "<p>No data available.</p>";

    const columns = Object.keys(jsonArray[0]);
    let tableHTML = '<table><thead><tr>';
    
    columns.forEach(col => {
        tableHTML += `<th>${col === 'index' ? 'Statistic' : col}</th>`;
    });
    tableHTML += '</tr></thead><tbody>';

    jsonArray.forEach(row => {
        tableHTML += '<tr>';
        columns.forEach(col => {
            let value = row[col];
            if (typeof value === 'number' && !Number.isInteger(value)) {
                value = value.toFixed(4);
            }
            if (value === null || value === "") value = "-";
            tableHTML += `<td>${value}</td>`;
        });
        tableHTML += '</tr>';
    });

    tableHTML += '</tbody></table>';
    return tableHTML;
}

// ==========================================
// 8. RESET APP LOGIC
// ==========================================
function resetApp() {
    if (confirm("Are you sure you want to reset the app? All unsaved progress will be lost.")) {
        window.location.reload();
    }
}