// Configuração para PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.11.338/pdf.worker.min.js`;

// Mapeamento dos elementos do DOM
const pdfInput = document.getElementById('pdf-input');
const statusDiv = document.getElementById('status');
const listaArquivosUl = document.getElementById('lista-arquivos');
const filtroArquivosInput = document.getElementById('filtro-arquivos');
const nomeArquivoAtivoDiv = document.getElementById('nome-arquivo-ativo');
const textoExtraidoDiv = document.getElementById('texto-extraido');
const btnLimparLista = document.getElementById('btn-limpar-lista');

// Elementos da Tabela Manual
const tabelaDadosManual = document.getElementById('tabela-dados-manual');
const btnCopiarTabelaManual = document.getElementById('btn-copiar-tabela-manual');
const btnLimparTabelaManual = document.getElementById('btn-limpar-tabela-manual');
const btnAddLinhaManual = document.getElementById('btn-add-linha-manual');
const btnAddColunaManual = document.getElementById('btn-add-coluna-manual');

// Elementos da Ferramenta Pescador
const buscaInput = document.getElementById('busca-input-inteligente');
const btnBuscaAnterior = document.getElementById('btn-busca-anterior');
const btnBuscaProximo = document.getElementById('btn-busca-proximo');
const btnPescar = document.getElementById('btn-pescar'); 

// Elementos da Tabela Pescador
const tabelaPescador = document.getElementById('tabela-pescador');
const btnCopiarTabelaPescador = document.getElementById('btn-copiar-tabela-pescador');
const btnLimparTabelaPescador = document.getElementById('btn-limpar-tabela-pescador');
// const btnAddLinhaPescador = document.getElementById('btn-add-linha-pescador');
// const btnAddColunaPescador = document.getElementById('btn-add-coluna-pescador');


let arquivosProcessados = {}; 
let arquivoAtivoId = null; 
let textoOriginalSemHTML = ""; // Armazena o texto puro
let textoSelecionadoManual = ''; // Armazena a seleção do mouse
let resultadosBusca = []; // Armazena os resultados da busca inteligente
let indiceBuscaAtual = -1; // Controla qual resultado está destacado


// --- 1. LÓGICA DE UPLOAD E PROCESSAMENTO OCR ---
// (Sem mudança)

pdfInput.addEventListener('change', async (event) => {
    const files = event.target.files;
    if (files.length === 0) return;
    if (files.length > 50) {
        alert("Você pode carregar no máximo 50 arquivos por vez.");
        return;
    }
    const psmMode = document.getElementById('psm-select').value;
    statusDiv.textContent = `Carregando ${files.length} arquivo(s) com modo PSM ${psmMode}...`;

    for (const file of files) {
        const fileId = `file-${Date.now()}-${Math.random()}`;
        arquivosProcessados[fileId] = {
            nome: file.name,
            texto: '',
            status: 'processando'
        };
        adicionarArquivoNaLista(fileId);
        processarArquivoPDF(file, fileId, psmMode);
    }
    statusDiv.textContent = `Processamento iniciado para ${files.length} arquivo(s).`;
});

async function processarArquivoPDF(file, fileId, psmMode) {
    try {
        const fileReader = new FileReader();
        fileReader.onload = async (e) => {
            const typedarray = new Uint8Array(e.target.result);
            const pdf = await pdfjsLib.getDocument(typedarray).promise;
            let textoCompleto = '';
            
            for (let i = 1; i <= pdf.numPages; i++) {
                atualizarStatusArquivo(fileId, `Processando pág. ${i}/${pdf.numPages}`, false, false);
                const page = await pdf.getPage(i);
                const viewport = page.getViewport({ scale: 3.0 }); 
                const canvas = document.createElement('canvas');
                
                const context = canvas.getContext('2d'); 
                
                canvas.height = viewport.height;
                canvas.width = viewport.width;
                await page.render({ canvasContext: context, viewport: viewport }).promise;
                
                const { data: { text } } = await Tesseract.recognize(canvas, 'por', { 
                    logger: m => console.log(m),
                    tessedit_pageseg_mode: psmMode 
                });
                textoCompleto += text + '\n\n';
            }
            
            arquivosProcessados[fileId].texto = textoCompleto;
            arquivosProcessados[fileId].status = 'concluido';
            atualizarStatusArquivo(fileId, 'Concluído', true, false); 
        };
        fileReader.readAsArrayBuffer(file);
    } catch (error) {
        console.error(`Erro ao processar ${file.name}:`, error);
        arquivosProcessados[fileId].status = 'erro';
        atualizarStatusArquivo(fileId, 'Erro', false, true); 
    }
}

// --- 2. GERENCIAMENTO DA INTERFACE (UI) ---

btnLimparLista.addEventListener('click', () => {
    if (confirm("Tem certeza que deseja limpar TODOS os arquivos da lista?")) {
        arquivosProcessados = {};
        listaArquivosUl.innerHTML = '';
        arquivoAtivoId = null;
        nomeArquivoAtivoDiv.textContent = 'Selecione um arquivo para ver o texto.';
        textoExtraidoDiv.innerHTML = '<p class="placeholder">O texto do documento selecionado aparecerá aqui...</p>';
        statusDiv.textContent = "Nenhum arquivo selecionado.";
        pdfInput.value = null; 
        limparDestaques(); 
    }
});

function adicionarArquivoNaLista(fileId) {
    const arquivo = arquivosProcessados[fileId];
    const li = document.createElement('li');
    li.dataset.fileId = fileId;
    li.innerHTML = `
        <span class="nome-arquivo">
            <span class="icon-status">🔄</span>
            ${arquivo.nome}
        </span>
        <span class="status-ocr processando">Pendente</span>
    `;
    li.addEventListener('click', () => exibirTextoDoArquivo(fileId));
    listaArquivosUl.appendChild(li);
}

function atualizarStatusArquivo(fileId, mensagem, concluido = false, erro = false) {
    const li = listaArquivosUl.querySelector(`[data-file-id="${fileId}"]`);
    if (!li) return;
    const statusSpan = li.querySelector('.status-ocr');
    const iconSpan = li.querySelector('.icon-status'); 
    statusSpan.textContent = mensagem;

    if (concluido) {
        statusSpan.classList.remove('processando');
        statusSpan.classList.add('concluido');
        iconSpan.textContent = '😊'; 
    } else if (erro) {
        statusSpan.classList.remove('processando');
        statusSpan.classList.add('erro');
        iconSpan.textContent = '❌'; 
    } else {
        iconSpan.textContent = '🔄';
    }
}

function exibirTextoDoArquivo(fileId) {
    arquivoAtivoId = fileId; 
    const arquivo = arquivosProcessados[fileId];
    document.querySelectorAll('#lista-arquivos li').forEach(item => item.classList.remove('active'));
    listaArquivosUl.querySelector(`[data-file-id="${fileId}"]`).classList.add('active');
    
    nomeArquivoAtivoDiv.textContent = arquivo.nome;
    if (arquivo.status === 'concluido') {
        textoExtraidoDiv.textContent = arquivo.texto;
        textoOriginalSemHTML = arquivo.texto; 
    } else if (arquivo.status === 'processando') {
        textoExtraidoDiv.innerHTML = `<p class="placeholder">O arquivo ainda está sendo processado...</p>`;
        textoOriginalSemHTML = "";
    } else {
        textoExtraidoDiv.innerHTML = `<p class="placeholder">Ocorreu um erro ao processar este arquivo.</p>`;
        textoOriginalSemHTML = "";
    }
    limparDestaques(); 
}

filtroArquivosInput.addEventListener('keyup', () => {
    const filtro = filtroArquivosInput.value.toLowerCase();
    document.querySelectorAll('#lista-arquivos li').forEach(li => {
        const nomeArquivo = li.querySelector('.nome-arquivo').textContent.toLowerCase();
        li.style.display = nomeArquivo.includes(filtro) ? 'flex' : 'none';
    });
});

// --- 3. LÓGICA DA TABELA MANUAL ---
// (Esta lógica só afeta a Tabela Manual)

// 1. Armazena o texto selecionado (para a Tabela Manual)
textoExtraidoDiv.addEventListener('mouseup', () => {
    const selecao = window.getSelection().toString().trim();
    if (selecao) {
        textoSelecionadoManual = selecao;
    }
});

// 2. Funcionalidade "Selecionar e Colar"
tabelaDadosManual.addEventListener('click', (event) => {
    const cell = event.target;
    if (cell.tagName === 'TD' && cell.isContentEditable && textoSelecionadoManual) {
        cell.textContent = textoSelecionadoManual;
        textoSelecionadoManual = ''; 
        window.getSelection().removeAllRanges(); 
    }
});

// (Botões da Tabela Manual - Sem Mudança)
btnLimparTabelaManual.addEventListener('click', () => {
    if (confirm("Limpar todos os dados da TABELA MANUAL?")) {
        tabelaDadosManual.querySelectorAll('td').forEach(cell => { cell.textContent = ''; });
    }
});
btnCopiarTabelaManual.addEventListener('click', () => {
    let csvContent = '';
    tabelaDadosManual.querySelectorAll('tr').forEach(row => {
        const cols = row.querySelectorAll('th, td');
        const rowData = Array.from(cols).map(col => `"${col.textContent.replace(/"/g, '""')}"`).join(',');
        csvContent += rowData + '\r\n';
    });
    navigator.clipboard.writeText(csvContent).then(() => alert("Tabela MANUAL copiada (CSV)!"));
});
btnAddLinhaManual.addEventListener('click', () => {
    const tbody = tabelaDadosManual.querySelector('tbody');
    const novaLinha = tbody.insertRow(); 
    const numColunas = tabelaDadosManual.querySelector('thead tr').childElementCount;
    for(let i = 0; i < numColunas; i++) {
        novaLinha.insertCell().contentEditable = "true";
    }
});
btnAddColunaManual.addEventListener('click', () => {
    const theadRow = tabelaDadosManual.querySelector('thead tr');
    const novoTh = document.createElement('th');
    novoTh.contentEditable = "true";
    novoTh.textContent = "Nova Coluna";
    theadRow.appendChild(novoTh);
    tabelaDadosManual.querySelectorAll('tbody tr').forEach(row => {
        row.insertCell().contentEditable = "true";
    });
});

// --- 4. LÓGICA DA BUSCA INTELIGENTE (PESCADOR) ---

// Limpa todos os destaques amarelos
function limparDestaques() {
    textoExtraidoDiv.innerHTML = textoOriginalSemHTML.replace(/\n/g, '<br>'); // Restaura o texto original
    resultadosBusca = [];
    indiceBuscaAtual = -1;
}

// Destaca o resultado atual
function destacarResultado() {
    if (indiceBuscaAtual < 0 || indiceBuscaAtual >= resultadosBusca.length) return;

    const match = resultadosBusca[indiceBuscaAtual];
    
    // Pega o texto ANTES do destaque, o texto A SER DESTACADO, e o DEPOIS
    const antes = textoOriginalSemHTML.substring(0, match.index);
    const destacado = textoOriginalSemHTML.substring(match.index, match.index + match.valor.length);
    const depois = textoOriginalSemHTML.substring(match.index + match.valor.length);

    // Reconstrói o HTML com o <span> de destaque
    textoExtraidoDiv.innerHTML = 
        `${antes.replace(/\n/g, '<br>')}` +
        `<span class="highlight-pesca">${destacado.replace(/\n/g, '<br>')}</span>` +
        `${depois.replace(/\n/g, '<br>')}`;
    
    // Rola a tela até o destaque
    const highlight = textoExtraidoDiv.querySelector('.highlight-pesca');
    if (highlight) {
        highlight.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

// Botão "Buscar ❯" (Inicia a Busca Inteligente)
btnBuscaProximo.addEventListener('click', () => {
    const termoBusca = buscaInput.value.trim();
    if (termoBusca === '') {
        alert("Digite uma etiqueta (ex: Nome) para buscar.");
        return;
    }

    // Se a busca for nova, limpa os resultados antigos
    if (termoBusca !== (resultadosBusca[0]?.etiqueta || '')) {
        limparDestaques();
        
        // 1. Cria o Regex: "Etiqueta\s*:\s*(.*)"
        // 'i' = ignora maiúscula/minúscula, 'g' = global (achar todos), 's' = . pega quebra de linha
        const regex = new RegExp(termoBusca + "\\s*:\\s*(.*)", "igs");
        let match;
        
        while ((match = regex.exec(textoOriginalSemHTML)) !== null) {
            resultadosBusca.push({
                etiqueta: termoBusca,
                valor: match[1].trim(), // Pega o grupo 1 (o resultado)
                index: match.index + match[0].indexOf(match[1]) // Posição do resultado no texto
            });
        }
        
        if (resultadosBusca.length === 0) {
            alert("Nenhum resultado encontrado para a etiqueta: " + termoBusca);
            return;
        }
        indiceBuscaAtual = 0; // Vai para o primeiro resultado
    } else {
        // Se for a mesma busca, apenas avança o índice
        indiceBuscaAtual = (indiceBuscaAtual + 1) % resultadosBusca.length; // Dá a volta
    }
    
    destacarResultado();
});

// Botão "❮ Anterior"
btnBuscaAnterior.addEventListener('click', () => {
    if (resultadosBusca.length === 0) {
        alert("Faça uma busca primeiro.");
        return;
    }
    
    indiceBuscaAtual--;
    if (indiceBuscaAtual < 0) {
        indiceBuscaAtual = resultadosBusca.length - 1; // Dá a volta para o final
    }
    
    destacarResultado();
});

// Botão "🐟 Pescar"
btnPescar.addEventListener('click', () => {
    // Pega o texto que está destacado (amarelo)
    const highlight = textoExtraidoDiv.querySelector('.highlight-pesca');
    let textoPescado = '';

    if (highlight) {
        textoPescado = highlight.textContent.trim();
    } else {
        // Se nada estiver destacado, pega a seleção manual (backup)
        textoPescado = window.getSelection().toString().trim();
    }

    if (textoPescado === '') {
        alert("Nenhum valor destacado ou selecionado para 'Pescar'.");
        return;
    }

    // Pega a etiqueta (o nome da coluna) da busca atual
    const etiqueta = (resultadosBusca[indiceBuscaAtual]?.etiqueta || 'Valor Pescado');

    // --- Lógica da Tabela Pescador ---
    const thead = tabelaPescador.querySelector('thead tr');
    let colunaAlvoIndex = -1;

    // 1. Procura se a coluna (etiqueta) já existe
    thead.querySelectorAll('th').forEach((th, index) => {
        if (th.textContent.trim().toLowerCase() === etiqueta.trim().toLowerCase()) {
            colunaAlvoIndex = index;
        }
    });

    // 2. Se a coluna não existe, cria ela
    if (colunaAlvoIndex === -1) {
        const novoTh = document.createElement('th');
        novoTh.contentEditable = "true";
        novoTh.textContent = etiqueta; // Usa a etiqueta como nome da coluna
        thead.appendChild(novoTh);
        colunaAlvoIndex = thead.children.length - 1; 

        // Adiciona uma célula vazia em todas as linhas anteriores para alinhar
        tabelaPescador.querySelectorAll('tbody tr').forEach(row => {
            row.insertCell().contentEditable = "true";
        });
    }

    // 3. Acha a primeira linha com célula vazia NESSA coluna
    let celulaAlvo = null;
    let linhas = tabelaPescador.querySelectorAll('tbody tr');
    
    for (const row of linhas) {
        const celula = row.children[colunaAlvoIndex];
        if (celula && celula.textContent.trim() === '') {
            celulaAlvo = celula;
            break;
        }
    }

    // 4. Se não achou linha com célula vazia, cria uma nova linha
    if (!celulaAlvo) {
        const novaLinha = tabelaPescador.querySelector('tbody').insertRow();
        const numColunas = thead.children.length;
        for (let i = 0; i < numColunas; i++) {
            const novaCelula = novaLinha.insertCell();
            novaCelula.contentEditable = "true";
            if (i === colunaAlvoIndex) {
                celulaAlvo = novaCelula; 
            }
        }
    }

    // 5. Coloca o valor e faz a animação
    celulaAlvo.textContent = textoPescado;
    
    celulaAlvo.scrollIntoView({ behavior: 'smooth', block: 'center' });
    celulaAlvo.classList.add('celula-pescada');
    setTimeout(() => {
        celulaAlvo.classList.remove('celula-pescada');
    }, 800);

    // Limpa a seleção do mouse
    window.getSelection().removeAllRanges();
});


// (Botões da Tabela Pescador)
btnLimparTabelaPescador.addEventListener('click', () => {
    if (confirm("Limpar todos os dados e colunas da TABELA PESCADOR?")) {
        // Apaga o cabeçalho e o corpo
        tabelaPescador.querySelector('thead').innerHTML = '<tr></tr>';
        tabelaPescador.querySelector('tbody').innerHTML = '';
        limparDestaques(); // Também limpa a busca
    }
});

btnCopiarTabelaPescador.addEventListener('click', () => {
    let csvContent = '';
    tabelaPescador.querySelectorAll('tr').forEach(row => {
        const cols = row.querySelectorAll('th, td');
        const rowData = Array.from(cols).map(col => `"${col.textContent.replace(/"/g, '""')}"`).join(',');
        csvContent += rowData + '\r\n';
    });
    navigator.clipboard.writeText(csvContent).then(() => alert("Tabela PESCADOR copiada (CSV)!"));
});