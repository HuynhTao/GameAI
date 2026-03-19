const GAME_WIDTH = 1000;
const GAME_HEIGHT = 680;
const WORLD_WIDTH = 2000;

class MainScene extends Phaser.Scene {
    constructor() {
        super({ key: 'MainScene' });
    }

    // ==========================================
    // 1. TẢI TÀI NGUYÊN (PRELOAD)
    // ==========================================
    preload() {
        this.load.image('bg', 'assets/background.png');
        
        // Player
        this.load.spritesheet('idle', 'assets/idle.png', { frameWidth: 96, frameHeight: 63 });
        this.load.spritesheet('walk', 'assets/walk.png', { frameWidth: 96, frameHeight: 63 });
        this.load.spritesheet('punch', 'assets/punch.png', { frameWidth: 96, frameHeight: 63 });
        // Không cần tải 'hurt' nữa vì ta dùng hiệu ứng chớp đỏ giống Bot
        
        // Enemy
        this.load.spritesheet('enemy-idle1', 'assets/Player Beat Em Up Enemy/Idle-outline-enemy.png', { frameWidth: 32, frameHeight: 32 });
        this.load.spritesheet('enemy-walk1', 'assets/Player Beat Em Up Enemy/Idle-outline-enemy.png', { frameWidth: 32, frameHeight: 32 });
        this.load.spritesheet('enemy-punch1', 'assets/Player Beat Em Up Enemy/Punch-outline-enemy.png', { frameWidth: 32, frameHeight: 32 });

        //vật cả
        this.load.image('car', 'assets/car.png');
        this.load.image('barrel', 'assets/barrel.png');
    }

    // ==========================================
    // 2. KHỞI TẠO BAN ĐẦU (CREATE)
    // ==========================================
    create() {
    this.isGameOver = false;

    // Môi trường
    this.bg = this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'bg').setOrigin(0, 0).setScrollFactor(0);
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, GAME_HEIGHT);
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, GAME_HEIGHT);

    // Nút bấm
    this.cursors = this.input.keyboard.createCursorKeys();
    this.attackKey = this.input.keyboard.addKey('SPACE');

    this.createAnimations();
    
    // THỨ TỰ QUAN TRỌNG: 
    // 2. Tạo chướng ngại vật 
    
    // 1. Tạo nhân vật
    this.setupPlayer();
    this.setupEnemy(600, 500);

    this.setupObstacles(); 
    
    // 3. Thiết lập va chạm giữa Player và Vật cản (đã có trong setupObstacles)
    
    this.setupUI();
    this.setupPathfinding();
    `this.drawDebugGrid();`
    this.cameras.main.startFollow(this.player);
    this.setupPlayerCombatEvents();

    this.input.keyboard.on('keydown-G', () => {
    this.gridGraphics.visible = !this.gridGraphics.visible;
    });
    try {
        this.setupPathfinding();
    } catch (error) {
        console.warn("EasyStar error");
    }
}

    // ==========================================
    // 3. VÒNG LẶP GAME CHÍNH (UPDATE)
    // ==========================================
    update() {
        this.bg.tilePositionX = this.cameras.main.scrollX;
        
        if (!this.isGameOver) {
            this.updatePlayer();
            this.updateEnemy();
        }
        // Sắp xếp thứ tự hiển thị theo trục Y
        // Ai ở dưới (Y lớn hơn) thì hiện đè lên trên
        this.children.each(child => {
            if (child.texture) { // Chỉ áp dụng cho sprite/image
                child.setDepth(child.y);
            }
        });
        this.updateUI(); // UI luôn cập nhật kể cả khi Game Over
    }

    // ==========================================
    // CÁC HÀM XỬ LÝ NHÂN VẬT & DI CHUYỂN
    // ==========================================

    createAnimations() {
        const createAnim = (key, asset, end, rate, repeat = -1) => {
            if (!this.anims.exists(key)) {
                this.anims.create({ key, frames: this.anims.generateFrameNumbers(asset, { start: 0, end }), frameRate: rate, repeat });
            }
        };
        createAnim('idle', 'idle', 3, 6);
        createAnim('walk', 'walk', 3, 8);
        createAnim('punch', 'punch', 2, 10, 0); // repeat: 0 để đấm 1 lần rồi dừng
        createAnim('enemy-idle-anim', 'enemy-idle1', 3, 6);
        createAnim('enemy-walk-anim', 'enemy-walk1', 3, 8);
        createAnim('enemy-punch-anim', 'enemy-punch1', 7, 10, 0);
    }

    setupPlayer() {
    this.player = this.physics.add.sprite(200, 500, 'idle');
    this.player.setScale(2).body.setAllowGravity(false);
    this.player.setCollideWorldBounds(true);
    this.player.setData({ hp: 100, maxHp: 100 });

    // --- SỬA TẠI ĐÂY ---
    // Giả sử sprite gốc cao 63px, ta chỉ lấy 15px ở phần chân để va chạm
    this.player.body.setSize(30, 15); 
    // Dịch box xuống dưới chân (tọa độ Y offset khoảng 48)
    this.player.body.setOffset(33, 48); 
    }

    // Hàm tạo Bot được làm riêng để có thể gọi lại nhiều lần (Hồi sinh)
    setupEnemy(x, y) {
        this.enemy = this.physics.add.sprite(x, y, 'enemy-idle1');
        this.enemy.setScale(4).body.setAllowGravity(false);
        this.enemy.setData({ hp: 100, maxHp: 100, isPunching: false, canPunch: true });

        // --- SỬA TẠI ĐÂY ---
        // Vì scale là 4 nên sprite rất to, ta thu hẹp box va chạm lại
        this.enemy.body.setSize(12, 6); 
        // Căn chỉnh offset sao cho box hồng nằm đúng dưới chân Bot
        this.enemy.body.setOffset(10, 26); 

        if (this.obstacles) {
            this.physics.add.collider(this.enemy, this.obstacles);
        }

        // Gắn sự kiện đấm cho mỗi Bot mới sinh ra
        this.enemy.on('animationupdate', (anim, frame) => {
            if (this.enemy && anim.key === 'enemy-punch-anim' && frame.index === 4) {
                let dist = Phaser.Math.Distance.Between(this.enemy.x, this.enemy.y, this.player.x, this.player.y);
                if (dist < 80 && Math.abs(this.enemy.y - this.player.y) < 30) this.hitPlayer();
            }
        });

        // Hồi chiêu đấm của Bot
        this.enemy.on('animationcomplete', (anim) => {
            if (this.enemy && anim.key === 'enemy-punch-anim') {
                this.enemy.setData('isPunching', false);
                this.time.delayedCall(1500, () => { if(this.enemy && this.enemy.active) this.enemy.setData('canPunch', true); });
            }
        });
    }

    updatePlayer() {
        if (!this.player || !this.player.active) return;

        const speed = 200;
        const isPunching = this.player.anims.currentAnim?.key === 'punch' && this.player.anims.isPlaying;

        // Xử lý bị đẩy lùi (giống Bot)
        if (Math.abs(this.player.body.velocity.x) > 50) {
            this.player.body.setVelocityX(this.player.body.velocity.x * 0.9);
            if (isPunching) return; // Đang đấm mà bị đẩy thì chịu
        } else if (isPunching) {
            this.player.setVelocity(0); // Đứng im khi đấm
            return; 
        }

        this.player.setVelocity(0);
        let moving = false;

        if (this.cursors.left.isDown) { this.player.setVelocityX(-speed); this.player.flipX = false; moving = true; }
        else if (this.cursors.right.isDown) { this.player.setVelocityX(speed); this.player.flipX = true; moving = true; }
        
        if (this.cursors.up.isDown) { this.player.setVelocityY(-speed); moving = true; }
        else if (this.cursors.down.isDown) { this.player.setVelocityY(speed); moving = true; }

        if (moving) {
            this.player.body.velocity.normalize().scale(speed);
            this.player.play('walk', true);
        }

        if (Phaser.Input.Keyboard.JustDown(this.attackKey)) {
            this.player.play('punch', true);
        } else if (!moving && !isPunching && this.player.anims.currentAnim?.key !== 'idle') {
            this.player.play('idle', true);
        }

        this.player.y = Phaser.Math.Clamp(this.player.y, 400, 800);
    }

    updateEnemy() {
        if (!this.enemy || !this.enemy.active || !this.enemy.body) return;

        // Xử lý Bot bị đẩy lùi
        if (Math.abs(this.enemy.body.velocity.x) > 50) {
            this.enemy.body.setVelocityX(this.enemy.body.velocity.x * 0.9);
            return; 
        } 
        
        if (this.enemy.getData('isPunching')) return;

        let dist = Phaser.Math.Distance.Between(this.enemy.x, this.enemy.y, this.player.x, this.player.y);
        let diffY = Math.abs(this.enemy.y - this.player.y);

        if (dist < 70 && diffY < 30 && this.enemy.getData('canPunch')) {
            this.enemy.setVelocity(0);
            this.enemy.setData({ isPunching: true, canPunch: false });
            this.enemy.play('enemy-punch-anim', true);
            this.enemy.flipX = this.player.x < this.enemy.x;
        } 
        else if (this.path && this.path.length > 0 && dist > 60) {
            let next = this.path[0];
            let tx = next.x * 32 + 16;
            let ty = next.y * 32 + 400 + 16; // Tọa độ tâm của ô lưới tiếp theo

            // Lấy tọa độ gót chân hiện tại của Bot
            let feetX = this.enemy.body.center.x;
            let feetY = this.enemy.body.bottom;

            // Tính góc đi từ chân Bot đến ô lưới
            let angle = Phaser.Math.Angle.Between(feetX, feetY, tx, ty);
            this.enemy.body.setVelocity(Math.cos(angle) * 120, Math.sin(angle) * 120);

            this.enemy.play('enemy-walk-anim', true);
            this.enemy.flipX = tx < feetX;

            // Kiểm tra xem gót chân đã bước tới ô lưới chưa
            if (Phaser.Math.Distance.Between(feetX, feetY, tx, ty) < 10) {
                this.path.shift();
            }
        } 
        else {
            this.enemy.setVelocity(0);
            this.enemy.play('enemy-idle-anim', true);
        }

        this.enemy.y = Phaser.Math.Clamp(this.enemy.y, 400, 800);
    }

    // ==========================================
    // CÁC HÀM CHIẾN ĐẤU & GAME OVER
    // ==========================================

    setupPlayerCombatEvents() {
        // Gây sát thương
        this.player.on('animationupdate', (anim, frame) => {
            if (anim.key === 'punch' && (frame.index === 1 || frame.index === 2)) {
                if (!this.enemy || !this.enemy.active || !this.enemy.body || this.enemy.alpha < 0.5) return;
                
                let dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.enemy.x, this.enemy.y);
                let diffY = Math.abs(this.player.y - this.enemy.y);
                let diffX = this.enemy.x - this.player.x;
                const isFacingCorrect = (diffX > 0 && this.player.flipX) || (diffX < 0 && !this.player.flipX);
                
                if (dist < 110 && diffY < 50 && isFacingCorrect) this.hitEnemy();
            }
        });

        // Tự động thu tay về idle sau khi đấm
        this.player.on('animationcomplete-punch', () => {
            if (this.player && this.player.active && !this.isGameOver) {
                this.player.play('idle', true);
            }
        });
    }

    hitPlayer() {
        if (!this.player || !this.player.active || this.isGameOver) return;
        
        let hp = Math.max(0, this.player.getData('hp') - 10);
        this.player.setData('hp', hp);
        
        // Hiệu ứng chớp đỏ giống Bot
        this.player.setTint(0xff0000); 
        this.time.delayedCall(150, () => { if(this.player && this.player.active) this.player.clearTint(); });
        
        // Bị đẩy lùi một chút
        const dir = this.player.x < this.enemy.x ? -1 : 1;
        this.player.setVelocityX(dir * 250);

        if (hp <= 0) {
            this.triggerGameOver(); // CHẾT THẬT SỰ
        } else {
            this.cameras.main.shake(100, 0.005);
        }
    }

    hitEnemy() {
        if (!this.enemy || !this.enemy.active) return;

        let enemyHp = Math.max(0, this.enemy.getData('hp') - 20);
        this.enemy.setData('hp', enemyHp);

        this.enemy.setTint(0xff0000); 
        this.time.delayedCall(150, () => { if (this.enemy && this.enemy.active) this.enemy.clearTint(); });

        const dir = this.enemy.x > this.player.x ? 1 : -1;
        this.enemy.setVelocityX(dir * 400);

        if (enemyHp <= 0) {
            this.enemy.body.enable = false; 
            this.enemy.removeAllListeners(); // Ngắt mọi sự kiện để tránh lỗi đấm lây
            this.enemy.setVelocity(0);

            this.tweens.add({
                targets: this.enemy,
                alpha: 0,
                scale: 0,
                duration: 500,
                onComplete: () => { 
                    if (this.enemy) {
                        this.enemy.destroy();
                        this.enemy = null; 
                        
                        // HỒI SINH BOT MỚI SAU 2 GIÂY NẾU GAME CHƯA OVER
                        if (!this.isGameOver) {
                            this.time.delayedCall(2000, () => { this.respawnEnemy(); });
                        }
                    }
                }
            });
            this.cameras.main.shake(200, 0.02);
        } else {
            this.cameras.main.shake(100, 0.005);
        }
    }

    respawnEnemy() {
        // Sinh ra xa Player một chút để không bị đè lên nhau
        let spawnX = this.player.x > WORLD_WIDTH / 2 ? this.player.x - 300 : this.player.x + 300;
        let spawnY = Phaser.Math.Between(450, 700);
        this.setupEnemy(spawnX, spawnY);
    }

    triggerGameOver() {
        this.isGameOver = true;
        
        // Vô hiệu hóa Player
        this.player.body.enable = false;
        this.player.setVelocity(0);
        this.player.setTint(0x555555); // Đổi màu xám xịt
        
        // Hiệu ứng ngã quỵ (xoay 90 độ và rớt xuống một chút)
        this.tweens.add({
            targets: this.player,
            angle: 90,
            y: this.player.y + 30,
            duration: 500
        });

        this.cameras.main.shake(400, 0.03);

        // Hiển thị chữ Game Over
        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 50, 'GAME OVER', { 
            fontSize: '80px', fill: '#ff0000', fontStyle: 'bold', stroke: '#000', strokeThickness: 6 
        }).setOrigin(0.5).setScrollFactor(0).setDepth(200);

        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 30, 'Nhấn F5 để chơi lại', { 
            fontSize: '24px', fill: '#ffffff'
        }).setOrigin(0.5).setScrollFactor(0).setDepth(200);
    }

    // ==========================================
    // CÁC HÀM UI & BẢN ĐỒ
    // ==========================================

    setupUI() {
        this.uiGraphics = this.add.graphics().setScrollFactor(0).setDepth(100);
        
        this.add.text(20, 20, 'PLAYER', { fontSize: '18px', fill: '#fff', fontStyle: 'bold' }).setScrollFactor(0).setDepth(100);
        this.enemyLabel = this.add.text(GAME_WIDTH - 120, 20, 'ENEMY', { fontSize: '18px', fill: '#fff', fontStyle: 'bold' }).setScrollFactor(0).setDepth(100);

        // ==========================================
        // THÊM UI DEBUG CHO A*
        // ==========================================
        
        // 1. Text góc dưới bên phải hiển thị mảng tọa độ
        this.aStarText = this.add.text(GAME_WIDTH - 20, GAME_HEIGHT - 20, 'A* Path: []', { 
            fontSize: '16px', 
            fill: '#00ff00', 
            backgroundColor: '#000000aa', // Nền đen mờ để dễ đọc
            padding: { x: 10, y: 5 } 
        })
        .setOrigin(1, 1) // Origin (1,1) giúp text tự động canh sát góc phải dưới
        .setScrollFactor(0)
        .setDepth(200);

        // 2. Graphics để vẽ đường chỉ thị đi lại trên Map (tùy chọn)
        this.debugGraphics = this.add.graphics().setDepth(90); // Dưới UI một chút

        this.gridGraphics = this.add.graphics().setDepth(5);
    }

    updateUI() {
        this.uiGraphics.clear();

        if (this.player && this.player.active) {
            this.drawStaticHB(20, 45, 200, 20, this.player.getData('hp'), this.player.getData('maxHp'), true);
        }

        if (this.enemy && this.enemy.active && this.enemy.getData('hp') > 0) {
            this.enemyLabel.setVisible(true);
            this.drawStaticHB(GAME_WIDTH - 220, 45, 200, 20, this.enemy.getData('hp'), this.enemy.getData('maxHp'), false);
        } else {
            this.enemyLabel.setVisible(false); 
        }
        this.uiGraphics.clear();

        // [Code cũ của bạn giữ nguyên: Vẽ máu Player và Enemy...]
        if (this.player && this.player.active) {
            this.drawStaticHB(20, 45, 200, 20, this.player.getData('hp'), this.player.getData('maxHp'), true);
        }

        if (this.enemy && this.enemy.active && this.enemy.getData('hp') > 0) {
            this.enemyLabel.setVisible(true);
            this.drawStaticHB(GAME_WIDTH - 220, 45, 200, 20, this.enemy.getData('hp'), this.enemy.getData('maxHp'), false);
        } else {
            this.enemyLabel.setVisible(false); 
        }

        // ==========================================
        // CẬP NHẬT GIAO DIỆN DEBUG A*
        // ==========================================
        this.debugGraphics.clear(); // Xóa đường vẽ cũ mỗi frame

        if (this.path && this.path.length > 0 && this.enemy && this.enemy.active) {
            // 1. Cập nhật Text ở góc dưới phải (Chỉ hiển thị 4 node tiếp theo cho đỡ dài)
            let pathString = this.path.slice(0, 4).map(p => `(${p.x},${p.y})`).join(' -> ');
            this.aStarText.setText(`A* Nodes: ${pathString}`);

            // 2. Vẽ đường Line màu xanh lá trên map để thấy rõ Bot đi thế nào
            this.debugGraphics.lineStyle(2, 0x00ff00, 0.8);
            this.debugGraphics.beginPath();
            
            // Điểm bắt đầu kẻ là vị trí hiện tại của con Bot
            this.debugGraphics.moveTo(this.enemy.x, this.enemy.y);
            
            // Kẻ tới từng điểm trong mảng path
            for (let i = 0; i < this.path.length; i++) {
                let p = this.path[i];
                // Tính toán tọa độ thực tế giống hệt cách bạn cho Bot di chuyển
                let tx = p.x * 32 + 16;
                let ty = p.y * 32 + 416; 
                this.debugGraphics.lineTo(tx, ty);
            }
            this.debugGraphics.strokePath();
            
        } else {
            // Nếu không có path (đã tới nơi hoặc đang tấn công)
            this.aStarText.setText('A* Nodes: Idle / Attacking');
        }
    }

    drawStaticHB(x, y, width, height, currentHp, maxHp, isPlayer = true) {
        const ratio = Math.max(0, currentHp / maxHp);
        
        this.uiGraphics.lineStyle(2, 0xffffff);
        this.uiGraphics.strokeRect(x, y, width, height);
        this.uiGraphics.fillStyle(0x000000, 0.7);
        this.uiGraphics.fillRect(x, y, width, height);

        let color = isPlayer ? 0x2ecc71 : 0xe74c3c;
        if (ratio < 0.3) color = 0xff0000;

        this.uiGraphics.fillStyle(color);
        this.uiGraphics.fillRect(x, y, width * ratio, height);
    }

    setupPathfinding() {
       if (typeof EasyStar === 'undefined') return;
        this.finder = new EasyStar.js();
        
        // Tạo lưới trống
        this.grid = Array.from({ length: 13 }, () => new Array(63).fill(0));

        // Đánh dấu vật cản lên lưới
        // Đánh dấu vật cản lên lưới (TỰ ĐỘNG THEO PHYSICS BODY)
        if (this.obstacles) {
            this.obstacles.getChildren().forEach(obs => {
                // Lấy tọa độ 4 cạnh của cái viền xanh dương
                let left = obs.body.left;
                let right = obs.body.right;
                let top = obs.body.top;
                let bottom = obs.body.bottom;

                // Quy đổi tọa độ Pixel sang tọa độ Grid
                let startGridX = Math.floor(left / 32);
                let endGridX = Math.floor(right / 32);
                // Nhớ trừ 400 vì bản đồ di chuyển của bạn bắt đầu từ Y=400
                let startGridY = Math.floor((top - 400) / 32);
                let endGridY = Math.floor((bottom - 400) / 32);

                // Tô đỏ tất cả các ô lưới nằm trong vùng viền xanh dương
                for (let y = startGridY; y <= endGridY; y++) {
                    for (let x = startGridX; x <= endGridX; x++) {
                        if (x >= 0 && x < 63 && y >= 0 && y < 13) {
                            this.grid[y][x] = 1; 
                        }
                    }
                }
            });
        }

        this.finder.setGrid(this.grid);
        this.finder.setAcceptableTiles([0]);
        this.finder.enableDiagonals();
        this.finder.enableCornerCutting(false);
        
        // [Phần vòng lặp this.time.addEvent giữ nguyên như cũ của bạn...]
        this.time.addEvent({ 
            delay: 500, loop: true, 
            callback: () => {
                if(this.enemy && this.enemy.active && this.player && this.player.active && !this.isGameOver) {
                    // Dùng center.x và bottom để lấy đúng tọa độ dưới gót chân
                    let startX = Math.floor(this.enemy.body.center.x / 32);
                    let startY = Math.floor((this.enemy.body.bottom - 400) / 32);
                    let endX = Math.floor(this.player.body.center.x / 32);
                    let endY = Math.floor((this.player.body.bottom - 400) / 32);

                    startX = Phaser.Math.Clamp(startX, 0, 62);
                    startY = Phaser.Math.Clamp(startY, 0, 12);
                    endX = Phaser.Math.Clamp(endX, 0, 62);
                    endY = Phaser.Math.Clamp(endY, 0, 12);

                    // Nhích chân ra ngoài nếu lỡ dẫm vào ô vật cản (ô màu đỏ)
                    if (this.grid[startY][startX] === 1) {
                        if (startX > 0 && this.grid[startY][startX - 1] === 0) startX--;
                        else if (startX < 62 && this.grid[startY][startX + 1] === 0) startX++;
                    }

                    this.finder.findPath(startX, startY, endX, endY, (path) => { 
                        if (path) this.path = path; 
                    });
                    this.finder.calculate();
                }
            } 
        });
}
     
    setupObstacles() {
        this.obstacles = this.physics.add.staticGroup();

        // --- 1. CHIẾC XE ---
        const car = this.obstacles.create(500, 500, 'car').setScale(2).setOrigin(0.5);
        car.setData('type', 'car'); 
        
        // BƯỚC 1: Bắt buộc cập nhật body theo scale mới TRƯỚC
        car.body.updateFromGameObject(); 

        // BƯỚC 2: Mới ép lại kích thước và dịch chuyển SAU
        car.body.setSize(260, 35); // Chiều rộng 240, chỉ cao 40 pixel ở phần bánh xe
        car.body.setOffset(10, 65); // Tinh chỉnh tọa độ Y để đẩy box xuống sát gầm xe

        // --- 2. THÙNG PHUY ---
        const barrel = this.obstacles.create(900, 580, 'barrel').setScale(2).setOrigin(0.5);
        barrel.setData('type', 'barrel');
        
        // Tương tự, gọi update trước
        barrel.body.updateFromGameObject(); 
        
        // Rồi mới ép size và offset
        barrel.body.setSize(110, 45); 
        barrel.body.setOffset(10, 40); 

        // Gán va chạm
        this.physics.add.collider(this.player, this.obstacles);
        this.physics.add.collider(this.enemy, this.obstacles);
    }
    drawDebugGrid() {
        if (!this.grid) return;
        this.gridGraphics.clear();

        for (let y = 0; y < this.grid.length; y++) {
            for (let x = 0; x < this.grid[y].length; x++) {
                let tx = x * 32;
                // SỬA 350 THÀNH 400 CHO KHỚP VỚI BẢN ĐỒ A*
                let ty = y * 32 + 400; 

                if (this.grid[y][x] === 1) {
                    this.gridGraphics.fillStyle(0xff0000, 0.3);
                    this.gridGraphics.fillRect(tx, ty, 32, 32);
                } else {
                    this.gridGraphics.lineStyle(1, 0xffffff, 0.1);
                    this.gridGraphics.strokeRect(tx, ty, 32, 32);
                }
            }
        }
    }
}

class MenuScene extends Phaser.Scene {
    constructor() {
        super({ key: 'MenuScene' });
    }

    preload() {
        // Tải ảnh nền cho menu nếu có, hoặc dùng tạm màu nền
        this.load.image('menu-bg', 'assets/background.png'); 
    }

    create() {
        // 1. Thêm ảnh nền (lấy từ assets của bạn)
        let bg = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'menu-bg');
        bg.setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
        bg.setTint(0x444444); // Làm tối nền đi một chút để nổi chữ

        // 2. Tiêu đề Game
        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 3, 'Game', {
            fontSize: '80px',
            fill: '#fff',
            fontStyle: 'bold',
            stroke: '#000',
            strokeThickness: 8
        }).setOrigin(0.5);

        // 3. Nút Start (Dùng Text làm nút cho nhanh và phong cách)
        const startBtn = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 50, 'START GAME', {
            fontSize: '40px',
            fill: '#ffcc00',
            backgroundColor: '#000',
            padding: { x: 20, y: 10 }
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true }); // Biến text thành nút bấm được

        // Hiệu ứng khi di chuột vào nút
        startBtn.on('pointerover', () => startBtn.setStyle({ fill: '#ffffff' }));
        startBtn.on('pointerout', () => startBtn.setStyle({ fill: '#ffcc00' }));

        // Sự kiện khi Click
        startBtn.on('pointerdown', () => {
            this.scene.start('MainScene'); // Chuyển sang màn chơi chính
        });

        // 4. Hướng dẫn điều khiển nhỏ bên dưới
        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 100, 'Arrows: Move | Space: Punch', {
            fontSize: '20px',
            fill: '#aaaaaa'
        }).setOrigin(0.5);

        // Làm tiêu đề nhấp nháy hoặc phóng to thu nhỏ nhẹ
        this.tweens.add({
            targets: startBtn,
            scale: 1.1,
            duration: 800,
            yoyo: true,
            repeat: -1
        });
    }
    
}
const config = {
    type: Phaser.AUTO,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    physics: { 
        default: 'arcade',
        arcade: { debug: false } // Để false cho game mượt
    },
    // Chú ý: Scene nào viết trước sẽ chạy trước (MenuScene)
    scene: [MenuScene, MainScene] 
};

new Phaser.Game(config);