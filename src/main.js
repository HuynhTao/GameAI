const GAME_WIDTH = 1000;
const GAME_HEIGHT = 680;
const WORLD_WIDTH = 2000;

// ==========================================
// 1. LỚP CÂY QUYẾT ĐỊNH (DECISION TREE)
// ==========================================
class TreeNode {
    evaluate() {}
}

class ConditionNode extends TreeNode {
    constructor(conditionFunc, trueNode, falseNode) {
        super();
        this.conditionFunc = conditionFunc;
        this.trueNode = trueNode;
        this.falseNode = falseNode;
    }
    evaluate() {
        if (this.conditionFunc()) {
            return this.trueNode.evaluate();
        } else {
            return this.falseNode.evaluate();
        }
    }
}

class ActionNode extends TreeNode {
    constructor(actionName) {
        super();
        this.actionName = actionName;
    }
    evaluate() {
        return this.actionName;
    }
}

// ==========================================
// 2. THUẬT TOÁN TÌM ĐƯỜNG A*
// ==========================================
function findPathCustom(grid, start, target) {
    const rows = grid.length;
    const cols = grid[0].length;

    let openList = [];
    let closedSet = new Set();

    let startNode = {
        x: start.x,
        y: start.y,
        g: 0,
        h: Math.abs(start.x - target.x) + Math.abs(start.y - target.y),
        parent: null
    };
    startNode.f = startNode.g + startNode.h;
    openList.push(startNode);

    while (openList.length > 0) {
        let current = openList.reduce((min, n) => n.f < min.f ? n : min, openList[0]);

        if (current.x === target.x && current.y === target.y) {
            let path = [];
            while (current.parent) {
                path.push({ x: current.x, y: current.y });
                current = current.parent;
            }
            return path.reverse();
        }

        openList = openList.filter(n => n !== current);
        closedSet.add(`${current.x},${current.y}`);

        [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => {
            let nx = current.x + dx, ny = current.y + dy;

            if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && grid[ny][nx] === 0 && !closedSet.has(`${nx},${ny}`)) {
                let gScore = current.g + 1;
                let neighbor = openList.find(n => n.x === nx && n.y === ny);

                if (!neighbor || gScore < neighbor.g) {
                    if (!neighbor) {
                        neighbor = { x: nx, y: ny, parent: current };
                        openList.push(neighbor);
                    }
                    neighbor.g = gScore;
                    neighbor.h = Math.abs(nx - target.x) + Math.abs(ny - target.y);
                    neighbor.f = neighbor.g + neighbor.h;
                    neighbor.parent = current;
                }
            }
        });
    }
    return null;
}

// ==========================================
// 3. MAIN SCENE
// ==========================================
class MainScene extends Phaser.Scene {
    constructor() {
        super({ key: 'MainScene' });
    }

    preload() {
        this.load.image('bg', 'assets/background.png');

        this.load.spritesheet('idle', 'assets/idle.png', { frameWidth: 96, frameHeight: 63 });
        this.load.spritesheet('walk', 'assets/walk.png', { frameWidth: 96, frameHeight: 63 });
        this.load.spritesheet('punch', 'assets/punch.png', { frameWidth: 96, frameHeight: 63 });

        this.load.spritesheet('enemy-idle1', 'assets/Player Beat Em Up Enemy/Idle-outline-enemy.png', { frameWidth: 32, frameHeight: 32 });
        this.load.spritesheet('enemy-walk1', 'assets/Player Beat Em Up Enemy/Idle-outline-enemy.png', { frameWidth: 32, frameHeight: 32 }); // Cần đổi ảnh walk cho bot nếu có
        this.load.spritesheet('enemy-punch1', 'assets/Player Beat Em Up Enemy/Punch-outline-enemy.png', { frameWidth: 32, frameHeight: 32 });

        this.load.image('car', 'assets/car.png');
        this.load.image('barrel', 'assets/barrel.png');
    }

    create() {
        this.isGameOver = false;
        
        // BIẾN QUẢN LÝ GAME: Đếm số bot đã diệt
        this.botsDefeated = 0;
        this.targetKills = 5;

        this.bg = this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'bg').setOrigin(0, 0).setScrollFactor(0);
        this.cameras.main.setBounds(0, 0, WORLD_WIDTH, GAME_HEIGHT);
        this.physics.world.setBounds(0, 0, WORLD_WIDTH, GAME_HEIGHT);

        this.cursors = this.input.keyboard.createCursorKeys();
        this.attackKey = this.input.keyboard.addKey('SPACE');

        this.createAnimations();

        this.setupPlayer();
        this.setupEnemy(600, 500);
        this.setupBotBrain(); 

        this.setupObstacles();

        this.setupUI();
        this.setupPathfinding();
        //this.drawDebugGrid();

        this.cameras.main.startFollow(this.player);
        this.setupPlayerCombatEvents();

        this.input.keyboard.on('keydown-G', () => {
            this.gridGraphics.visible = !this.gridGraphics.visible;
        });
    }

    update() {
        this.bg.tilePositionX = this.cameras.main.scrollX;

        if (!this.isGameOver) {
            this.updatePlayer();
            this.updateEnemy();
        }

        this.children.each(child => {
            if (child.texture) {
                child.setDepth(child.y);
            }
        });

        this.updateUI();
    }

    createAnimations() {
        const createAnim = (key, asset, end, rate, repeat = -1) => {
            if (!this.anims.exists(key)) {
                this.anims.create({ key, frames: this.anims.generateFrameNumbers(asset, { start: 0, end }), frameRate: rate, repeat });
            }
        };
        createAnim('idle', 'idle', 3, 6);
        createAnim('walk', 'walk', 3, 8);
        createAnim('punch', 'punch', 2, 10, 0);
        createAnim('enemy-idle-anim', 'enemy-idle1', 3, 6);
        createAnim('enemy-walk-anim', 'enemy-walk1', 3, 8);
        createAnim('enemy-punch-anim', 'enemy-punch1', 7, 10, 0);
    }

    setupPlayer() {
        this.player = this.physics.add.sprite(200, 500, 'idle');
        this.player.setScale(2).body.setAllowGravity(false);
        this.player.setCollideWorldBounds(true);
        // THÊM: canAttack để check cooldown (delay) khi đánh
        this.player.setData({ hp: 100, maxHp: 100, canAttack: true });
        this.player.body.setSize(30, 15);
        this.player.body.setOffset(33, 48);
    }

    setupEnemy(x, y) {
        this.enemy = this.physics.add.sprite(x, y, 'enemy-idle1');
        this.enemy.setScale(4).body.setAllowGravity(false);
        this.enemy.setCollideWorldBounds(true);

        this.enemy.setData({
            hp: 100, maxHp: 100,
            isPunching: false, canPunch: true,
            comboCount: 0,
            lastHealTime: 0,
            isRecovering: false
        });

        this.enemy.body.setSize(8, 6);
        this.enemy.body.setOffset(10, 26);

        if (this.obstacles) {
            this.physics.add.collider(this.enemy, this.obstacles);
        }

        this.enemy.on('animationupdate', (anim, frame) => {
            if (this.enemy && anim.key === 'enemy-punch-anim' && frame.index === 4) {
                let dist = Phaser.Math.Distance.Between(this.enemy.x, this.enemy.y, this.player.x, this.player.y);
                if (dist < 80 && Math.abs(this.enemy.y - this.player.y) < 30) this.hitPlayer();
            }
        });

        this.enemy.on('animationcomplete', (anim) => {
            if (this.enemy && anim.key === 'enemy-punch-anim') {
                this.enemy.setData('isPunching', false);

                let hpRatio = this.enemy.getData('hp') / this.enemy.getData('maxHp');
                let comboCount = this.enemy.getData('comboCount');
                let cooldown = 500; 

                if (hpRatio <= 0.5) {
                    comboCount++;
                    if (comboCount < 3) {
                        cooldown = 0; 
                        this.enemy.setData('comboCount', comboCount);
                    } else {
                        cooldown = 1200; 
                        this.enemy.setData('comboCount', 0); 
                    }
                } else {
                    this.enemy.setData('comboCount', 0); 
                }

                this.time.delayedCall(cooldown, () => {
                    if (this.enemy && this.enemy.active) this.enemy.setData('canPunch', true);
                });
            }
        });
    }

    setupBotBrain() {
        const fleeAction = new ActionNode('FLEE');
        const idleAction = new ActionNode('IDLE');
        const punchAction = new ActionNode('PUNCH');
        const chaseAction = new ActionNode('CHASE');

        const canPunchNode = new ConditionNode(
            () => {
                let dist = Phaser.Math.Distance.Between(this.enemy.x, this.enemy.y, this.player.x, this.player.y);
                return dist < 70 && Math.abs(this.enemy.y - this.player.y) < 30 && this.enemy.getData('canPunch');
            },
            punchAction,
            chaseAction
        );

        const isSafeNode = new ConditionNode(
            () => Phaser.Math.Distance.Between(this.enemy.x, this.enemy.y, this.player.x, this.player.y) > 250,
            idleAction,
            fleeAction
        );

        this.decisionTree = new ConditionNode(
            () => {
                let hpRatio = this.enemy.getData('hp') / this.enemy.getData('maxHp');
                if (hpRatio <= 0.25) this.enemy.setData('isRecovering', true);
                if (hpRatio >= 0.40) this.enemy.setData('isRecovering', false);

                return this.enemy.getData('isRecovering');
            },
            isSafeNode,
            canPunchNode
        );
    }

    updatePlayer() {
        if (!this.player || !this.player.active) return;

        if (this.player.getData('isStunned')) {
            return; 
        }
        const speed = 200;
        const isPunching = this.player.anims.currentAnim?.key === 'punch' && this.player.anims.isPlaying;

        if (Math.abs(this.player.body.velocity.x) > 50) {
            this.player.body.setVelocityX(this.player.body.velocity.x * 0.9);
            if (isPunching) return;
        } else if (isPunching) {
            this.player.setVelocity(0);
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

        // DELAY TẤN CÔNG (COOLDOWN 0.2s - 200ms)
        if (Phaser.Input.Keyboard.JustDown(this.attackKey) && this.player.getData('canAttack')) {
            this.player.play('punch', true);
            this.player.setData('canAttack', false);
            
            // Hồi chiêu sau 200ms
            this.time.delayedCall(200, () => {
                if (this.player && this.player.active) {
                    this.player.setData('canAttack', true);
                }
            });
        } else if (!moving && !isPunching && this.player.anims.currentAnim?.key !== 'idle') {
            this.player.play('idle', true);
        }

        this.player.y = Phaser.Math.Clamp(this.player.y, 400, 800);
    }

    updateEnemy() {
        if (!this.enemy || !this.enemy.active) return;

        if (this.enemy.getData('isStunned')) {
            return; 
        }
        if (this.enemy.getData('isPunching')) return;

        const action = this.decisionTree.evaluate();
        this.enemy.setData('currentAction', action);

        switch (action) {
            case 'FLEE':
                this.executeFlee();
                break;
            case 'PUNCH':
                this.executePunch();
                break;
            case 'CHASE':
                this.executePathfinding();
                break;
            case 'IDLE':
                this.executeIdle();
                break;
        }
        this.enemy.y = Phaser.Math.Clamp(this.enemy.y, 400, 800);
    }

    // ==========================================
    // CÁC HÀM THỰC THI HÀNH ĐỘNG CỦA BOT
    // ==========================================
    executeFlee() {
        const speed = 100;
        const dirX = this.enemy.x > this.player.x ? 1 : -1;
        const dirY = this.enemy.y > this.player.y ? 1 : -1;

        this.enemy.setVelocity(dirX * speed, dirY * speed);
        this.enemy.flipX = dirX < 0; // Quay mặt ngược lại để chạy
        this.enemy.play('enemy-walk-anim', true);
    }

    executePunch() {
        if (!this.enemy.getData('canPunch')) return;

        this.enemy.setVelocity(0);
        this.enemy.setData('isPunching', true);
        this.enemy.setData('canPunch', false);

        this.enemy.flipX = this.player.x < this.enemy.x; // Quay mặt về phía player
        this.enemy.play('enemy-punch-anim', true);
    }

    executePathfinding() {
        if (!this.path || this.path.length === 0) {
            this.enemy.setVelocity(0);
            this.enemy.play('enemy-idle-anim', true);
            return;
        }

        let nextNode = this.path[0];
        let targetX = nextNode.x * 32 + 16;
        let targetY = nextNode.y * 32 + 400 + 16;
        let botX = this.enemy.body.center.x;
        let botY = this.enemy.body.center.y;

        let dx = targetX - botX;
        let dy = targetY - botY;
        let dist = Math.sqrt(dx * dx + dy * dy);
        let speed = 120;

        if (dist > 15) {
            this.enemy.setVelocityX((dx / dist) * speed);
            this.enemy.setVelocityY((dy / dist) * speed);
            this.enemy.flipX = this.enemy.body.velocity.x < 0;
            this.enemy.play('enemy-walk-anim', true);
        } else {
            this.path.shift();
        }
    }

    executeIdle() {
        this.enemy.setVelocity(0);
        this.enemy.play('enemy-idle-anim', true);

        let currentTime = this.time.now;
        let lastHealTime = this.enemy.getData('lastHealTime') || 0;
        let hp = this.enemy.getData('hp');
        let maxHp = this.enemy.getData('maxHp');

        if (currentTime - lastHealTime >= 1000) { 
            let healLimit = maxHp * 0.4; 

            if (hp < healLimit) {
                let healAmount = maxHp * 0.05; 
                let newHp = Math.min(hp + healAmount, healLimit); 
                this.enemy.setData('hp', newHp);

                this.enemy.setTint(0x00ff00);
                this.time.delayedCall(150, () => {
                    if (this.enemy && this.enemy.active) this.enemy.clearTint();
                });
            }
            this.enemy.setData('lastHealTime', currentTime);
        }
    }

    setupPlayerCombatEvents() {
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

        this.player.on('animationcomplete-punch', () => {
            if (this.player && this.player.active && !this.isGameOver) {
                this.player.play('idle', true);
            }
        });
    }

    hitPlayer() {
        if (!this.player || !this.player.active || this.isGameOver) return;
        
        if (this.player.getData('isStunned')) return;

        let hp = Math.max(0, this.player.getData('hp') -10);
        this.player.setData('hp', hp);
        
        this.player.setData('isStunned', true);
        this.player.setTint(0xff0000); 
        this.player.setVelocity(0, 0); 

        this.time.delayedCall(200, () => { 
            if(this.player && this.player.active) {
                this.player.clearTint(); 
                this.player.setData('isStunned', false);
            }
        });
        
        const dir = this.player.x < this.enemy.x ? -1 : 1;
        this.player.setVelocityX(dir * 150); 

        if (hp <= 0) {
            this.triggerGameOver(); 
        } else {
            this.cameras.main.shake(100, 0.005);
        }
    }

    hitEnemy() {
        if (!this.enemy || !this.enemy.active) return;
        
        this.enemy.setData('isPunching', false); 
        this.enemy.setData('canPunch', true); 
        this.enemy.anims.stop(); 

        let enemyHp = Math.max(0, this.enemy.getData('hp') - 10);
        this.enemy.setData('hp', enemyHp);

        this.enemy.setData('isStunned', true);
        this.enemy.setTint(0xffaa00);
        this.enemy.setVelocity(0, 0); 
        this.enemy.play('enemy-idle-anim', true); 

        this.time.delayedCall(200, () => {
            if (this.enemy && this.enemy.active) {
                this.enemy.clearTint();
                this.enemy.setData('isStunned', false);
                this.path = []; 
            }
        });

        const dir = this.enemy.x > this.player.x ? 1 : -1;
        this.enemy.setVelocityX(dir * 50);

        if (enemyHp <= 0) {
            // TĂNG ĐIỂM TIÊU DIỆT KHI BOT CHẾT
            this.botsDefeated++;

            this.enemy.body.enable = false;
            this.enemy.removeAllListeners();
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

                        if (!this.isGameOver) {
                            // KIỂM TRA ĐIỀU KIỆN THẮNG (5 KILLS)
                            if (this.botsDefeated >= this.targetKills) {
                                this.triggerWinGame();
                            } else {
                                this.time.delayedCall(2000, () => { this.respawnEnemy(); });
                            }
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
        let spawnX = this.player.x > WORLD_WIDTH / 2 ? this.player.x - 300 : this.player.x + 300;
        let spawnY = Phaser.Math.Between(450, 700);
        this.setupEnemy(spawnX, spawnY);
    }

    triggerGameOver() {
        this.isGameOver = true;

        this.player.body.enable = false;
        this.player.setVelocity(0);
        this.player.setTint(0x555555);

        this.tweens.add({
            targets: this.player,
            angle: 90,
            y: this.player.y + 30,
            duration: 500
        });

        this.cameras.main.shake(400, 0.03);

        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 50, 'GAME OVER', {
            fontSize: '80px', fill: '#ff0000', fontStyle: 'bold', stroke: '#000', strokeThickness: 6
        }).setOrigin(0.5).setScrollFactor(0).setDepth(200);

        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 30, 'Nhấn F5 để chơi lại', {
            fontSize: '24px', fill: '#ffffff'
        }).setOrigin(0.5).setScrollFactor(0).setDepth(200);
    }

    // HÀM MỚI: XỬ LÝ KHI WIN GAME
    triggerWinGame() {
        this.isGameOver = true;

        this.player.body.enable = false;
        this.player.setVelocity(0);
        this.player.play('idle', true); // Dừng lại tạo dáng

        // Hiệu ứng ăn mừng (nhảy nhẹ)
        this.tweens.add({
            targets: this.player,
            y: this.player.y - 40,
            duration: 300,
            yoyo: true,
            repeat: 2
        });

        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 50, 'YOU WIN!', {
            fontSize: '80px', fill: '#00ff00', fontStyle: 'bold', stroke: '#000', strokeThickness: 6
        }).setOrigin(0.5).setScrollFactor(0).setDepth(200);

        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 30, 'Nhấn F5 để chơi lại', {
            fontSize: '24px', fill: '#ffffff'
        }).setOrigin(0.5).setScrollFactor(0).setDepth(200);
    }

    setupUI() {
        this.uiGraphics = this.add.graphics().setScrollFactor(0).setDepth(100);

        this.add.text(20, 20, 'PLAYER', { fontSize: '18px', fill: '#fff', fontStyle: 'bold' }).setScrollFactor(0).setDepth(100);
        this.enemyLabel = this.add.text(GAME_WIDTH - 120, 20, 'ENEMY', { fontSize: '18px', fill: '#fff', fontStyle: 'bold' }).setScrollFactor(0).setDepth(100);
        
        // THÊM DÒNG HIỂN THỊ ĐÃ TIÊU DIỆT
        this.killCountText = this.add.text(GAME_WIDTH / 2, 20, `ĐÃ TIÊU DIỆT: 0/5`, { fontSize: '20px', fill: '#ffcc00', fontStyle: 'bold' }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(100);

        // BẢNG LOG CHI TIẾT (SUPER DETAILED) - GIỮ NGUYÊN HOÀN TOÀN
        this.botLogText = this.add.text(GAME_WIDTH - 20, 90, 'Đang tải dữ liệu AI...', {
            fontSize: '13px',
            fontFamily: 'monospace',
            fill: '#00ffcc',
            backgroundColor: '#000000dd',
            padding: { x: 12, y: 12 },
            lineSpacing: 6
        })
            .setOrigin(1, 0)
            .setScrollFactor(0)
            .setDepth(200);

        this.debugGraphics = this.add.graphics().setDepth(90);
        this.gridGraphics = this.add.graphics().setDepth(5);
    }

    updateUI() {
        this.uiGraphics.clear();

        // Cập nhật text Kill Count
        if (this.killCountText) {
            this.killCountText.setText(`ĐÃ TIÊU DIỆT: ${this.botsDefeated}/${this.targetKills}`);
        }

        // VẼ HP PLAYER
        if (this.player) {
            this.drawStaticHB(20, 50, 200, 20, this.player.getData('hp'), this.player.getData('maxHp'), true);
        }

        // VẼ HP ENEMY
        if (this.enemy) {
            this.drawStaticHB(GAME_WIDTH - 220, 50, 200, 20, this.enemy.getData('hp'), this.enemy.getData('maxHp'), false);
        }

        // CẬP NHẬT LOG CHI TIẾT (Bản nguyên gốc không thay đổi)
        if (this.enemy && this.enemy.active && this.player && this.player.active) {
            
            // 1. Chỉ số cơ bản
            let dist = Math.round(Phaser.Math.Distance.Between(this.player.x, this.player.y, this.enemy.x, this.enemy.y));
            let action = this.enemy.getData('currentAction') || 'NONE';
            let hp = this.enemy.getData('hp');
            let maxHp = this.enemy.getData('maxHp');
            let hpRatio = hp / maxHp;

            // 2. Chỉ số Vật lý & Trạng thái
            let vx = Math.round(this.enemy.body.velocity.x);
            let vy = Math.round(this.enemy.body.velocity.y);
            let facing = this.enemy.flipX ? 'Trái (<)' : 'Phải (>)';
            let currentAnim = this.enemy.anims.currentAnim ? this.enemy.anims.currentAnim.key : 'none';
            let canPunch = this.enemy.getData('canPunch') ? 'CÓ' : 'ĐANG COOLDOWN';

            // 3. Tọa độ lưới (Grid)
            let botGridX = Math.floor(this.enemy.body.center.x / 32);
            let botGridY = Math.floor((this.enemy.body.center.y - 400) / 32);
            let pGridX = Math.floor(this.player.body.center.x / 32);
            let pGridY = Math.floor((this.player.body.center.y - 400) / 32);

            // 4. Phân tích Lý luận của AI (Reasoning)
            let reasoning = "";
            if (this.enemy.getData('isRecovering')) {
                reasoning = dist > 250 ? "[Đang hồi sức] -> Nghỉ ngơi & Hồi máu" : "[Máu thấp & Nguy hiểm] -> BỎ CHẠY";
            } else {
                if (dist < 70 && Math.abs(this.enemy.y - this.player.y) < 30 && this.enemy.getData('canPunch')) {
                    let cCount = this.enemy.getData('comboCount');
                    reasoning = cCount > 0 ? `[Liên Hoàn Combo] -> HIT ${cCount + 1}` : `[Trong tầm đánh & Sẵn sàng] -> ĐẤM`;
                } else {
                    reasoning = "[Ngoài tầm đánh / Đang Cooldown] -> TÌM ĐƯỜNG";
                }
            }

            // 5. Chi tiết đường đi A* (Hiển thị 4 node tiếp theo)

            let pathPreview = "Không có đường";
            if (this.path && this.path.length > 0) {
                let nodes = this.path.slice(0, 4).map(p => `[${p.x},${p.y}]`);
                pathPreview = nodes.join(" → ");
                if (this.path.length > 4) pathPreview += " ...";
            }

            // LẮP RÁP CHUỖI TEXT
            let isStunned = this.enemy.getData('isStunned') ? 'BỊ CHOÁNG 😵' : 'BÌNH THƯỜNG';
            let logString =
                `🧠 [QUYẾT ĐỊNH AI]\n` +
                `Trạng thái:  [ ${this.enemy.getData('isStunned') ? 'STUNNED' : action} ]\n` +
                `Cơ thể:      ${isStunned}\n` +
                `Lý do:      ${this.enemy.getData('isStunned') ? 'Bị trúng đòn của Player' : reasoning}\n\n` +
                `🏃 [TRẠNG THÁI VẬT LÝ]\n` +
                `HP:         ${hp}/${maxHp} (${Math.round(hpRatio * 100)}%)\n` +
                `Khoảng cách:${dist} px\n` +
                `Hướng mặt:  ${facing} | Hoạt ảnh: ${currentAnim}\n` +
                `Vận tốc:    Vx: ${vx}, Vy: ${vy}\n` +
                `Sẵn sàng đấm: ${canPunch}\n\n` +
                `🗺️ [A* PATHFINDING]\n` +
                `Bot Grid:   [${botGridX}, ${botGridY}] \n` +
                `Player Grid:[${pGridX}, ${pGridY}]\n` +
                `Số bước A*: ${this.path ? this.path.length : 0} bước\n` +
                `Lộ trình:   ${pathPreview}`;

            this.botLogText.setText(logString);
        } else if (!this.enemy || !this.enemy.active) {
            this.botLogText.setText('💀 BOT ĐÃ BỊ TIÊU DIỆT\nChờ hồi sinh...');
        }

        this.debugGraphics.clear();
        if (this.path && this.path.length > 0 && this.enemy?.active) {
            this.debugGraphics.lineStyle(2, 0x00ff00, 0.8);
            this.debugGraphics.beginPath();
            this.debugGraphics.moveTo(this.enemy.body.center.x, this.enemy.body.center.y);
            for (let i = 0; i < this.path.length; i++) {
                let p = this.path[i];
                let tx = p.x * 32 + 16;
                let ty = p.y * 32 + 400 + 16;
                if (i === this.path.length - 1 && this.player?.active) {
                    this.debugGraphics.lineTo(this.player.body.center.x, this.player.body.center.y);
                } else {
                    this.debugGraphics.lineTo(tx, ty);
                }
            }
            this.debugGraphics.strokePath();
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
        this.grid = Array.from({ length: 13 }, () => new Array(63).fill(0));

        if (this.obstacles) {
            this.obstacles.getChildren().forEach(obs => {
                let bodyLeft   = obs.body.position.x;
                let bodyTop    = obs.body.position.y;
                let bodyRight  = bodyLeft + obs.body.width;
                let bodyBottom = bodyTop  + obs.body.height;

                let gxStart = Math.floor(bodyLeft / 32);
                let gxEnd   = Math.floor((bodyRight - 1) / 32);
                let gyStart = Math.floor((bodyTop - 400) / 32);
                let gyEnd   = Math.floor((bodyBottom - 1 - 400) / 32);

                for (let gy = gyStart; gy <= gyEnd; gy++) {
                    for (let gx = gxStart; gx <= gxEnd; gx++) {
                        if (gy >= 0 && gy < this.grid.length && gx >= 0 && gx < this.grid[0].length) {
                            this.grid[gy][gx] = 1;
                        }
                    }
                }
            });
            //this.drawDebugGrid();
        }

        this.time.addEvent({
            delay: 500,
            loop: true,
            callback: () => {
                if (!this.enemy || !this.player || this.isGameOver) return;

                let start = {
                    x: Phaser.Math.Clamp(Math.floor(this.enemy.body.center.x / 32), 0, 62),
                    y: Phaser.Math.Clamp(Math.floor((this.enemy.body.center.y - 400) / 32), 0, 12)
                };

                let target = {
                    x: Phaser.Math.Clamp(Math.floor(this.player.body.center.x / 32), 0, 62),
                    y: Phaser.Math.Clamp(Math.floor((this.player.body.center.y - 400) / 32), 0, 12)
                };

                const newPath = findPathCustom(this.grid, start, target);
                if (newPath) {
                    this.path = newPath;
                }
            }
        });
    }

    setupObstacles() {
        this.obstacles = this.physics.add.staticGroup();

        const car = this.obstacles.create(480, 480, 'car').setScale(2).setOrigin(0.5);
        car.setData('type', 'car');
        car.body.updateFromGameObject();
        car.body.setSize(250, 20); 
        car.body.setOffset(20, 72);  

        const barrel = this.obstacles.create(900, 580, 'barrel').setScale(2).setOrigin(0.5);
        barrel.setData('type', 'barrel');
        barrel.body.updateFromGameObject();
        barrel.body.setSize(110, 20);
        barrel.body.setOffset(10, 65);

        this.physics.add.collider(this.player, this.obstacles);
        this.physics.add.collider(this.enemy, this.obstacles);
    }

    drawDebugGrid() {
        if (!this.grid) return;
        this.gridGraphics.clear();

        for (let y = 0; y < this.grid.length; y++) {
            for (let x = 0; x < this.grid[y].length; x++) {
                let tx = x * 32;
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
        this.load.image('menu-bg', 'assets/background.png');
    }

    create() {
        let bg = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'menu-bg');
        bg.setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
        bg.setTint(0x444444);

        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 3, 'Game', {
            fontSize: '80px', fill: '#fff', fontStyle: 'bold', stroke: '#000', strokeThickness: 8
        }).setOrigin(0.5);

        const startBtn = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 50, 'START GAME', {
            fontSize: '40px', fill: '#ffcc00', backgroundColor: '#000', padding: { x: 20, y: 10 }
        })
            .setOrigin(0.5)
            .setInteractive({ useHandCursor: true });

        startBtn.on('pointerover', () => startBtn.setStyle({ fill: '#ffffff' }));
        startBtn.on('pointerout', () => startBtn.setStyle({ fill: '#ffcc00' }));
        startBtn.on('pointerdown', () => { this.scene.start('MainScene'); });

        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 100, 'Arrows: Move | Space: Punch', {
            fontSize: '20px', fill: '#aaaaaa'
        }).setOrigin(0.5);

        this.tweens.add({
            targets: startBtn, scale: 1.1, duration: 800, yoyo: true, repeat: -1
        });
    }
}

const config = {
    type: Phaser.AUTO,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    physics: {
        default: 'arcade',
        arcade: { debug: false } 
    },
    scene: [MenuScene, MainScene]
};

new Phaser.Game(config);
