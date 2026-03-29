// Image Compressor Script
class ImageCompressor {
    constructor() {
        this.images = [];
        this.compressedBlobs = [];
        this.init();
    }

    init() {
        const fileInput = document.getElementById('file-input');
        const uploadZone = document.getElementById('upload-zone');
        const compressAllBtn = document.getElementById('compress-all');
        const downloadAllBtn = document.getElementById('download-all');
        const clearAllBtn = document.getElementById('clear-all');

        // File input
        fileInput.addEventListener('change', (e) => this.handleFiles(e.target.files));

        // Drag & drop
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(event => {
            uploadZone.addEventListener(event, (e) => this.handleDrag(e));
        });

        compressAllBtn.addEventListener('click', () => this.compressAll());
        downloadAllBtn.addEventListener('click', () => this.downloadAll());
        clearAllBtn.addEventListener('click', () => this.clearAll());
    }

    handleDrag(e) {
        e.preventDefault();
        e.stopPropagation();

        const uploadZone = document.getElementById('upload-zone');
        
        if (e.type === 'dragenter' || e.type === 'dragover') {
            uploadZone.classList.add('dragover');
        } else if (e.type === 'dragleave') {
            uploadZone.classList.remove('dragover');
        } else if (e.type === 'drop') {
            uploadZone.classList.remove('dragover');
            this.handleFiles(e.dataTransfer.files);
        }
    }

    handleFiles(files) {
        Array.from(files).forEach(file => {
            if (file.type.startsWith('image/') && file.size > 0) {
                this.addImage(file);
            }
        });
    }

    addImage(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = document.createElement('img');
            img.src = e.target.result;
            img.onload = () => {
                const imageData = {
                    file: file,
                    originalSize: (file.size / 1024).toFixed(1),
                    targetSize: 100, // KB default
                    format: 'jpeg', // 'jpeg' or 'png'
                    preview: img.src,
                    compressedBlob: null,
                    id: Date.now() + Math.random()
                };
                this.images.push(imageData);
                this.renderImages();
            };
        };
        reader.readAsDataURL(file);
    }

    renderImages() {
        const container = document.getElementById('images-container');
        container.innerHTML = '';
        this.images.forEach((image, index) => {
            const card = this.createImageCard(image, index);
            container.appendChild(card);
        });
        this.updateControls();
    }

    createImageCard(image, index) {
        const div = document.createElement('div');
        div.className = 'image-card';
        div.dataset.index = index;

        const preview = document.createElement('img');
        preview.src = image.preview;
        preview.className = 'image-preview';
        preview.alt = image.file.name;

        const info = document.createElement('div');
        info.className = 'card-info';
        info.innerHTML = `Original: ${image.originalSize} KB`;

        const targetSizeDiv = document.createElement('div');
        targetSizeDiv.className = 'target-size';
        targetSizeDiv.innerHTML = `
            <label>Target size (KB): 
                <input type="range" min="10" max="500" value="${image.targetSize}" data-index="${index}">
                <input type="number" min="10" max="500" value="${image.targetSize}" data-index="${index}">
            </label>
        `;

        const sizeInfo = document.createElement('div');
        sizeInfo.className = 'sizes';
        if (image.compressedBlob) {
            const compSize = (image.compressedBlob.size / 1024).toFixed(1);
            sizeInfo.innerHTML = `<span class="compressed-size">${compSize} KB</span>`;
        } else {
            sizeInfo.innerHTML = '<span class="original-size">Not compressed</span>';
        }

        const actions = document.createElement('div');
        actions.className = 'card-actions';
        actions.innerHTML = `
            <button class="btn btn-primary compress-btn" data-index="${index}">Compress</button>
            <button class="btn btn-secondary download-btn" data-index="${index}" ${!image.compressedBlob ? 'disabled' : ''}>Download</button>
            <button class="btn btn-danger remove-btn" data-index="${index}">Remove</button>
        `;

        div.append(preview, info, targetSizeDiv, sizeInfo, actions);

        // Event listeners
        targetSizeDiv.querySelectorAll('input[data-index="' + index + '"]').forEach(input => {
            input.addEventListener('input', (e) => {
                image.targetSize = parseInt(e.target.value);
            });
        });

        actions.querySelector('.compress-btn').addEventListener('click', () => this.compressImage(index));
        actions.querySelector('.download-btn').addEventListener('click', () => this.downloadImage(index));
        actions.querySelector('.remove-btn').addEventListener('click', () => this.removeImage(index));

        return div;
    }

    async compressImage(index) {
        const image = this.images[index];
        if (image.compressedBlob) return;

        this.setProgress(0, `Compressing ${image.file.name}...`);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const img = new Image();
        img.src = image.preview;
        
        await new Promise(resolve => img.onload = resolve);
        
        // Max canvas size for performance
        const maxDim = 1920;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width *= ratio;
            height *= ratio;
        }
        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);

        const targetSizeBytes = image.targetSize * 1024;
        image.compressedBlob = await this.findOptimalQuality(canvas, targetSizeBytes);

        this.renderImages();
        this.setProgress(100);
    }

    async findOptimalQuality(canvas, targetSizeBytes) {
        let low = 0.1, high = 1.0;
        let bestBlob = null;
        let bestQuality = 1.0;
        let bestSize = Infinity;

        for (let i = 0; i < 10; i++) {
            const mid = (low + high) / 2;
            const blob = await this.canvasToBlob(canvas, mid, 'jpeg');
            const size = blob.size;

            this.setProgress((i + 1) / 10 * 50);

            if (size > targetSizeBytes) {
                high = mid;
            } else {
                low = mid;
                if (size < bestSize) {
                    bestSize = size;
                    bestBlob = blob;
                    bestQuality = mid;
                }
            }
        }

        // Final pass at best quality
        if (bestBlob) {
            return bestBlob;
        } else {
            return await this.canvasToBlob(canvas, bestQuality, 'jpeg');
        }
    }

    canvasToBlob(canvas, quality, format = 'jpeg') {
        const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
        const q = format === 'jpeg' ? quality : 1.0;
        return new Promise(resolve => {
            canvas.toBlob(resolve, mimeType, q);
        });
    }

    async findOptimalPngScale(img, targetSizeBytes, origWidth, origHeight) {
        let low = 0.1, high = 1.0;
        let bestBlob = null;
        let bestScale = 1.0;
        let bestSize = Infinity;

        for (let i = 0; i < 10; i++) {
            const mid = (low + high) / 2;
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            canvas.width = origWidth * mid;
            canvas.height = origHeight * mid;
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const blob = await this.canvasToBlob(canvas, 1.0, 'png');
            const size = blob.size;

            this.setProgress((i + 1) / 10 * 50 + 50);

            if (size > targetSizeBytes) {
                high = mid;
            } else {
                low = mid;
                if (size < bestSize) {
                    bestSize = size;
                    bestBlob = blob;
                    bestScale = mid;
                }
            }
        }

        return bestBlob || await this.canvasToBlob(canvas, 1.0, 'png');
    }

    compressAll() {
        this.images.forEach((_, index) => {
            if (!this.images[index].compressedBlob) {
                this.compressImage(index);
            }
        });
    }

    async downloadImage(index) {
        const image = this.images[index];
        const url = URL.createObjectURL(image.compressedBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `compressed_${image.file.name}`;
        a.click();
        URL.revokeObjectURL(url);
    }

    async downloadAll() {
        const zip = new JSZip();
        for (let i = 0; i < this.images.length; i++) {
            if (this.images[i].compressedBlob) {
                zip.file(`compressed_${this.images[i].file.name}`, this.images[i].compressedBlob);
            }
        }
        const zipBlob = await zip.generateAsync({type: 'blob'});
        const url = URL.createObjectURL(zipBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'compressed_images.zip';
        a.click();
        URL.revokeObjectURL(url);
    }

    removeImage(index) {
        this.images.splice(index, 1);
        this.renderImages();
    }

    clearAll() {
        this.images = [];
        this.compressedBlobs = [];
        document.getElementById('images-container').innerHTML = '';
        this.updateControls();
        document.getElementById('progress-container').style.display = 'none';
    }

    updateControls() {
        const hasImages = this.images.length > 0;
        const hasCompressed = this.images.some(img => img.compressedBlob);
        document.getElementById('compress-all').disabled = !hasImages;
        document.getElementById('download-all').disabled = !hasCompressed;
    }

    setProgress(percent, text = null) {
        const container = document.getElementById('progress-container');
        container.style.display = 'block';
        document.getElementById('progress-fill').style.width = percent + '%';
        document.getElementById('progress-text').textContent = text || `${percent}%`;
        
        if (percent === 100) {
            setTimeout(() => container.style.display = 'none', 1000);
        }
    }
}

// Initialize app
new ImageCompressor();
