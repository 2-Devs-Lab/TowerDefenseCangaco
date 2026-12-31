import * as THREE from 'three';
import {
  createCartoonMesh,
  createContactShadow,
  trimSmallMeshShadows,
  mergeStaticChildren,
} from '../scene/ToonMaterials.js';
import { getFaceTexture, getLeatherTexture } from '../scene/ProceduralTextures.js';
import { ENEMY_COLORS, PALETTE, STATE_COLORS } from '../scene/Palette.js';
import { bossPhaseForHp, bossProfile } from '../core/Expansion.js';
import { popScale, prefersReducedMotion } from '../utils/Juice.js';

let _nextEnemyId = 1;
const _geomCache = new Map();

function cachedGeom(key, factory) {
  if (!_geomCache.has(key)) {
    _geomCache.set(key, factory());
  }
  return _geomCache.get(key);
}

/**
 * Invasor do bando do cangaço remodelado (EPIC-12):
 * - Rosto chibi expressivo pintado em textura
 * - Pernas e braços articulados balançando na marcha
 * - Chapéu de cangaceiro meia-lua com aba frontal dobrada e estrelas metálicas
 * - Bornais de couro, cartucheira, peixeira/rifle e estandarte + ombreiras nos Chefes
 */
export class Enemy {
  constructor({
    typeId,
    stats,
    routeIndex = 0,
    bossTitle = null,
    ability = null,
    riderStats = null,
    coopUid = null,
  }) {
    this.id = _nextEnemyId++;
    // Id determinístico no coop (onda+ordem de spawn) p/ deduplicar no servidor.
    this.coopUid = coopUid;
    this.typeId = typeId;
    this.name = bossTitle || stats.name;
    this.role = stats.role;
    this.isBoss = Boolean(stats.isBoss);
    this.isRegionalBoss = Boolean(stats.isRegionalBoss);
    this.ability = ability;
    this.stats = stats;
    this.riderStats = riderStats;

    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;
    this.baseSpeed = stats.speed;
    this.armor = stats.armor || 0;
    this.ballisticResist = stats.ballisticResist || 0;
    this.slowResistance = stats.slowResistance || 0;
    this.damageResist = stats.damageResist || {};
    this.damageVuln = stats.damageVuln || {};
    this.slowVulnerability = stats.slowVulnerability || 1;
    this.healAura = stats.healAura || null;
    this._healAuraTimer = 1.2;
    this.reward = stats.reward;
    this.villageDamage = stats.villageDamage || 1;

    this.routeIndex = routeIndex;
    this.waveNumber = 0;
    this.progress = 0;
    this.alive = true;
    this.reachedVillage = false;

    this.slowFactor = 0;
    this.slowTimer = 0;
    this.stunTimer = 0;
    this.burnDps = 0;
    this.burnTimer = 0;
    this.bleedDps = 0;
    this.bleedTimer = 0;
    this.hasteBonus = 0;
    this.hasteTimer = 0;

    this.shieldHp = 0;
    this.maxShieldHp = 0;
    this.shieldTimer = 0;
    this.abilityCooldown = ability ? Math.max(3.5, ability.cooldown * 0.45) : 0;
    this.bossProfile = this.isBoss ? bossProfile({ typeId }) : null;
    this.bossPhase = null;
    this._baseArmor = this.armor;

    this._hitFlashTimer = 0;
    this._walkPhase = Math.random() * Math.PI * 2;
    this._animTime = 0;

    this.mesh = this._buildModel();
    trimSmallMeshShadows(this.mesh);
    this._buildHealthBar();
    this._buildManualTargetMarker();
    // Mira manual: qualquer parte do boneco resolve para este inimigo.
    this.mesh.traverse((node) => {
      node.userData.enemy = this;
    });
  }

  _buildModel() {
    if (this.typeId === 'carro_boi') return this._buildOxCartModel();
    const root = new THREE.Group();
    const s = this.isRegionalBoss
      ? 1.62
      : this.isBoss
        ? 1.42
        : this.typeId === 'coiteiro' || this.typeId === 'corredor_polvora'
          ? 0.88
          : this.typeId === 'couraceiro'
            ? 1.18
            : 1.0;

    // Sombra oval de contato no chão
    root.add(createContactShadow(0.46 * s, 0.38 * s, 0.42));

    const body = new THREE.Group();
    body.name = 'body';
    // Mob redondo de desenho: largo, compacto e colorido por tipo.
    body.scale.set(s * 1.28, s * 1.04, s * 1.28);
    root.add(body);

    // Cores bem distintas por tipo (issue #81): dá para ler a horda de longe.
    const palettes = {
      cabra: { coat: '#c25e24', pants: 0x7d4e1e, scarf: ENEMY_COLORS.cabra, hat: 0x8a5a1e },
      coiteiro: { coat: '#6fae3f', pants: 0x3d7a2e, scarf: ENEMY_COLORS.coiteiro, hat: 0x7d5c1e },
      rifle: { coat: '#7a4a9e', pants: 0x4e2e70, scarf: ENEMY_COLORS.rifle, hat: 0x54300f },
      couraceiro: { coat: '#5a6b7a', pants: 0x33404c, scarf: 0xd9e6f2, hat: 0x2e3a44 },
      corredor_polvora: { coat: '#e8b400', pants: 0x8a5a00, scarf: 0xff6229, hat: 0x6b4a00 },
      meizinheiro: { coat: '#2e9e6b', pants: 0x1e5c3e, scarf: 0xb8ffd9, hat: 0x14532d },
      chefe_bando: {
        coat: '#b02a1e',
        pants: 0x5e1a12,
        scarf: ENEMY_COLORS.chefe_bando,
        hat: 0x4a2410,
      },
      chefe_regiao: {
        coat: '#5e2440',
        pants: 0x33122a,
        scarf: ENEMY_COLORS.chefe_regiao,
        hat: 0x331a0d,
      },
    };
    const pal = palettes[this.typeId] || palettes.cabra;
    const leatherTex = getLeatherTexture(pal.coat);

    // Pernas articuladas + alpercatas de couro
    const makeLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.12, 0.24, 0);
      const leg = createCartoonMesh(
        cachedGeom('enemy_leg_v3', () => new THREE.CapsuleGeometry(0.09, 0.14, 4, 6)),
        pal.pants,
        { thickness: 0.025 }
      );
      leg.position.y = -0.11;
      pivot.add(leg);

      // Alpercata de couro cru com tira sobre o pé.
      const boot = createCartoonMesh(
        cachedGeom('enemy_boot', () => new THREE.BoxGeometry(0.15, 0.07, 0.24)),
        0xc9a06b,
        { thickness: 0.02 }
      );
      boot.position.set(0, -0.21, 0.05);
      pivot.add(boot);
      const strap = createCartoonMesh(
        cachedGeom('enemy_boot_strap', () => new THREE.BoxGeometry(0.16, 0.05, 0.07)),
        0x8a5a30,
        { thickness: 0.014 }
      );
      strap.position.set(0, -0.16, 0.08);
      pivot.add(strap);
      return pivot;
    };

    this._legL = makeLeg(-1);
    this._legR = makeLeg(1);
    body.add(this._legL, this._legR);

    // Gibão de couro texturizado
    const torso = createCartoonMesh(
      cachedGeom('enemy_torso_v3', () => new THREE.CylinderGeometry(0.29, 0.34, 0.42, 9)),
      0xffffff,
      { thickness: 0.04, map: leatherTex }
    );
    torso.position.y = 0.44;
    torso.scale.set(1.18, 1, 1.08);
    body.add(torso);
    for (const side of [-1, 1]) {
      const shoulder = createCartoonMesh(
        cachedGeom('enemy_shoulder_v4', () => new THREE.SphereGeometry(0.16, 9, 7)),
        pal.pants,
        { thickness: 0.026 }
      );
      shoulder.position.set(side * 0.34, 0.6, 0.01);
      shoulder.scale.set(1.15, 0.8, 1.05);
      body.add(shoulder);
    }

    // Bornal de couro na cintura
    const satchel = createCartoonMesh(
      cachedGeom('enemy_satchel', () => new THREE.BoxGeometry(0.16, 0.2, 0.22)),
      0x9b6633,
      { thickness: 0.024 }
    );
    satchel.position.set(-0.27, 0.38, -0.02);
    satchel.rotation.z = 0.15;
    body.add(satchel);

    // Cinto de couro com fivela dourada.
    const belt = createCartoonMesh(
      cachedGeom('enemy_belt', () => new THREE.CylinderGeometry(0.29, 0.3, 0.09, 10)),
      0x4a2c16,
      { thickness: 0.022 }
    );
    belt.position.y = 0.27;
    body.add(belt);
    const buckle = createCartoonMesh(
      cachedGeom('enemy_buckle', () => new THREE.BoxGeometry(0.11, 0.08, 0.04)),
      0xf7cf47,
      { thickness: 0.012, emissive: 0xd49b1a, emissiveIntensity: 0.3 }
    );
    buckle.position.set(0, 0.27, 0.3);
    body.add(buckle);

    // Cartucheira cruzada: fina para a infantaria, larga com balas
    // douradas enfileiradas para Rifle e Chefes.
    const heavyBandolier = this.typeId === 'rifle' || this.isBoss;
    const bandolier = createCartoonMesh(
      cachedGeom(
        heavyBandolier ? 'bandolier_v2' : 'bandolier_light',
        () => new THREE.BoxGeometry(0.48, heavyBandolier ? 0.11 : 0.07, 0.34)
      ),
      heavyBandolier ? 0xcf9b3e : 0x8a5a30,
      { thickness: 0.024 }
    );
    bandolier.position.set(0, 0.47, 0);
    bandolier.rotation.z = 0.52;
    body.add(bandolier);
    if (heavyBandolier) {
      for (let i = 0; i < 5; i++) {
        const bullet = createCartoonMesh(
          cachedGeom('bandolier_bullet', () => new THREE.CylinderGeometry(0.026, 0.026, 0.09, 6)),
          0xf7cf47,
          { thickness: 0.01, emissive: 0xd49b1a, emissiveIntensity: 0.25 }
        );
        const t = -0.16 + i * 0.08;
        bullet.position.set(t * Math.cos(0.52), 0.47 + t * Math.sin(0.52) + 0.03, 0.18);
        bullet.rotation.z = 0.52;
        body.add(bullet);
      }
    }

    // Braços articulados + armas temáticas
    const makeArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.28, 0.56, 0);
      const sleeve = createCartoonMesh(
        cachedGeom('enemy_arm_v3', () => new THREE.CapsuleGeometry(0.082, 0.18, 4, 6)),
        0xffffff,
        { thickness: 0.024, map: leatherTex }
      );
      sleeve.position.y = -0.11;
      pivot.add(sleeve);

      const hand = createCartoonMesh(
        cachedGeom('enemy_hand_v3', () => new THREE.SphereGeometry(0.088, 6, 5)),
        0xe5b085,
        { thickness: 0.02 }
      );
      hand.position.y = -0.22;
      pivot.add(hand);
      return pivot;
    };

    this._armL = makeArm(-1);
    this._armR = makeArm(1);
    body.add(this._armL, this._armR);

    // Arma na mão direita conforme arquétipo
    if (this.typeId === 'rifle') {
      const stock = createCartoonMesh(
        cachedGeom('rifle_stock', () => new THREE.BoxGeometry(0.08, 0.11, 0.42)),
        0x784624,
        { thickness: 0.02 }
      );
      stock.position.set(0, -0.2, 0.18);
      this._armR.add(stock);

      const barrel = createCartoonMesh(
        cachedGeom('rifle_barrel_v4', () => new THREE.CylinderGeometry(0.045, 0.05, 0.68, 6)),
        0x343130,
        { thickness: 0.018 }
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, -0.18, 0.55);
      this._armR.add(barrel);
      this._armR.rotation.x = -0.5;
    } else if (this.typeId === 'cabra' || this.typeId === 'coiteiro') {
      // Peixeira sertaneja brilhante
      const blade = createCartoonMesh(
        cachedGeom('peixeira_v4', () => new THREE.BoxGeometry(0.055, 0.13, 0.46)),
        0xd9dfe3,
        { thickness: 0.018 }
      );
      blade.position.set(0, -0.2, 0.2);
      this._armR.add(blade);
    }

    // Ombreiras blindadas e Estandarte rasgado nos Chefes
    if (this.isBoss) {
      for (const side of [-1, 1]) {
        const pauldron = createCartoonMesh(
          cachedGeom('boss_pauldron', () => new THREE.SphereGeometry(0.15, 8, 6)),
          this.isRegionalBoss ? 0xd9a12b : 0x6b3a20,
          { thickness: 0.028 }
        );
        pauldron.position.set(side * 0.31, 0.62, 0);
        pauldron.scale.set(1.1, 0.75, 1.0);
        body.add(pauldron);
      }

      const pole = createCartoonMesh(
        cachedGeom('boss_pole', () => new THREE.CylinderGeometry(0.034, 0.034, 1.85, 6)),
        0x5a341b,
        { thickness: 0.018 }
      );
      pole.position.set(0.32, 1.08, -0.16);
      pole.rotation.z = -0.12;
      body.add(pole);

      const flag = createCartoonMesh(
        cachedGeom('boss_flag_v2', () => new THREE.BoxGeometry(0.58, 0.66, 0.055)),
        this.isRegionalBoss ? 0x9e1b32 : 0xc92c28,
        { thickness: 0.028 }
      );
      flag.position.set(0.62, 1.62, -0.16);
      flag.rotation.z = -0.12;
      flag.userData.noMerge = true;
      body.add(flag);

      // Emblema estrela no estandarte
      const emblem = createCartoonMesh(
        cachedGeom('boss_emblem', () => new THREE.OctahedronGeometry(0.12, 0)),
        0xf7cf47,
        { thickness: 0.018, emissive: 0xd49b1a, emissiveIntensity: 0.3 }
      );
      emblem.position.set(0.62, 1.62, -0.11);
      body.add(emblem);
      this._flagMesh = flag;
    }

    // Lenço colorido no pescoço
    const scarf = createCartoonMesh(
      cachedGeom('scarf_v3', () => new THREE.TorusGeometry(0.26, 0.088, 6, 10)),
      pal.scarf,
      { thickness: 0.026 }
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.66;
    body.add(scarf);
    const scarfTail = createCartoonMesh(
      cachedGeom('scarf_tail', () => new THREE.BoxGeometry(0.16, 0.3, 0.045)),
      pal.scarf,
      { thickness: 0.018 }
    );
    scarfTail.position.set(0.14, 0.5, -0.26);
    scarfTail.rotation.x = 0.35;
    scarfTail.userData.noMerge = true;
    body.add(scarfTail);
    this._scarfTail = scarfTail;

    // Cabeça chibi com rosto expressivo pintado!
    const headGroup = new THREE.Group();
    headGroup.position.y = 0.9;
    body.add(headGroup);
    this._headGroup = headGroup;
    const head = createCartoonMesh(
      cachedGeom('enemy_head_v4', () => new THREE.SphereGeometry(0.34, 12, 10)),
      0xffffff,
      { thickness: 0.042, map: getFaceTexture(this.typeId) }
    );
    headGroup.add(head);

    // Chapéu meia-lua menor e inclinado: rosto/arma legíveis de cima.
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.24, -0.06);
    hatGroup.rotation.x = -0.2;
    headGroup.add(hatGroup);
    this._hatGroup = hatGroup;

    const hatBrim = createCartoonMesh(
      cachedGeom('cangaco_brim_v4', () => new THREE.CylinderGeometry(0.4, 0.42, 0.06, 12)),
      pal.hat,
      { thickness: 0.036 }
    );
    hatBrim.rotation.x = -0.06;
    hatGroup.add(hatBrim);

    const hatCrown = createCartoonMesh(
      cachedGeom('cangaco_crown_v4', () => new THREE.CylinderGeometry(0.22, 0.29, 0.22, 10)),
      pal.hat,
      { thickness: 0.034 }
    );
    hatCrown.position.y = 0.12;
    hatGroup.add(hatCrown);

    // Aba frontal meia-lua virada para cima (marca registrada do cangaço!)
    const frontCrest = createCartoonMesh(
      cachedGeom(
        'cangaco_crest',
        () =>
          new THREE.CylinderGeometry(0.32, 0.34, 0.07, 10, 1, false, -Math.PI * 0.45, Math.PI * 0.9)
      ),
      pal.hat,
      { thickness: 0.03 }
    );
    frontCrest.rotation.x = Math.PI / 2 - 0.25;
    frontCrest.position.set(0, 0.15, 0.22);
    frontCrest.scale.setScalar(0.82);
    hatGroup.add(frontCrest);

    // Faixa de couro do chapéu (dourada nos chefes) e pluma imponente.
    const hatBand = createCartoonMesh(
      cachedGeom('cangaco_band', () => new THREE.CylinderGeometry(0.29, 0.3, 0.07, 10)),
      this.isBoss ? 0xd9a12b : pal.scarf,
      {
        thickness: 0.02,
        emissive: this.isBoss ? 0x9a6d12 : pal.scarf,
        emissiveIntensity: 0.22,
      }
    );
    hatBand.position.y = 0.05;
    hatGroup.add(hatBand);
    if (this.isBoss) {
      const plume = createCartoonMesh(
        cachedGeom('boss_plume', () => new THREE.ConeGeometry(0.09, 0.5, 6)),
        this.isRegionalBoss ? 0xffc21c : 0xe01f1f,
        {
          thickness: 0.02,
          emissive: this.isRegionalBoss ? 0xb8860b : 0x8f1414,
          emissiveIntensity: 0.35,
        }
      );
      plume.position.set(-0.24, 0.42, -0.05);
      plume.rotation.z = 0.45;
      hatGroup.add(plume);
      // Capa curta atrás dos ombros: silhueta de chefe de longe.
      const cape = createCartoonMesh(
        cachedGeom('boss_cape', () => new THREE.BoxGeometry(0.56, 0.72, 0.06)),
        this.isRegionalBoss ? 0x6e1428 : 0x7a1a1a,
        { thickness: 0.026 }
      );
      cape.position.set(0, 0.42, -0.3);
      cape.rotation.x = 0.16;
      cape.userData.noMerge = true;
      body.add(cape);
      this._capeMesh = cape;
    }

    // Estrelas/tachinhas douradas na aba do chapéu
    const starPositions = this.isBoss ? [-0.14, 0, 0.14] : [0];
    for (const sx of starPositions) {
      const star = createCartoonMesh(
        cachedGeom(
          'hat_star_v2',
          () => new THREE.OctahedronGeometry(this.isBoss ? 0.075 : 0.055, 0)
        ),
        0xf7cf47,
        { thickness: 0.015, emissive: 0xd49b1a, emissiveIntensity: 0.35 }
      );
      star.position.set(sx, 0.17, 0.33);
      hatGroup.add(star);
    }

    // Bolha de escudo para Chefe de Região
    if (this.isRegionalBoss) {
      const shieldMesh = new THREE.Mesh(
        cachedGeom('boss_shield_sphere', () => new THREE.SphereGeometry(1.12, 14, 12)),
        new THREE.MeshBasicMaterial({
          color: 0xf7cf47,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        })
      );
      shieldMesh.position.y = 0.95;
      shieldMesh.visible = false;
      root.add(shieldMesh);
      this._shieldBubble = shieldMesh;
    }

    // Anel de lentidão
    const slowRing = new THREE.Mesh(
      cachedGeom('slow_ring', () => {
        const g = new THREE.RingGeometry(0.34, 0.48, 14);
        g.rotateX(-Math.PI / 2);
        return g;
      }),
      new THREE.MeshBasicMaterial({
        color: 0x45e0cf,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    slowRing.position.y = 0.05;
    slowRing.visible = false;
    root.add(slowRing);
    this._slowRing = slowRing;

    this._bodyGroup = body;
    this._scaleBase = s;
    // Escala cartoon larga/compacta precisa sobreviver ao squash de dano:
    // guardar os três eixos evita o mob “emagrecer” no primeiro update.
    this._bodyBaseScale = { x: s * 1.14, y: s * 0.94, z: s * 1.14 };
    mergeStaticChildren(body, { recursive: true });
    mergeStaticChildren(hatGroup);
    mergeStaticChildren(this._legL);
    mergeStaticChildren(this._legR);
    mergeStaticChildren(this._armL);
    mergeStaticChildren(this._armR);
    return root;
  }

  /** Carro de Boi do Bando: boi, carroça de madeira, rodas grandes e 4 cangaceiros em cima. */
  _buildOxCartModel() {
    const root = new THREE.Group();
    root.add(createContactShadow(0.95, 1.25, 0.45));
    const body = new THREE.Group();
    root.add(body);
    this._cartWheels = [];
    this._cartRiders = [];

    const wood = 0x8f5732;
    const darkWood = 0x6b3d1e;

    // Carroça: estrado, laterais de ripas e carga coberta
    const bed = createCartoonMesh(
      cachedGeom('cart_bed', () => new THREE.BoxGeometry(1.15, 0.16, 1.7)),
      wood,
      { thickness: 0.04 }
    );
    bed.position.set(0, 0.72, -0.35);
    body.add(bed);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const slat = createCartoonMesh(
          cachedGeom('cart_slat', () => new THREE.BoxGeometry(0.07, 0.42, 0.16)),
          darkWood,
          { thickness: 0.022 }
        );
        slat.position.set(side * 0.56, 0.98, -1.05 + i * 0.46);
        body.add(slat);
      }
      const rail = createCartoonMesh(
        cachedGeom('cart_rail', () => new THREE.BoxGeometry(0.08, 0.09, 1.7)),
        wood,
        { thickness: 0.024 }
      );
      rail.position.set(side * 0.56, 1.2, -0.35);
      body.add(rail);

      // Roda grande de madeira com aro e cubo
      const wheel = new THREE.Group();
      wheel.position.set(side * 0.66, 0.52, -0.55);
      const rim = createCartoonMesh(
        cachedGeom('cart_wheel_rim', () => new THREE.TorusGeometry(0.5, 0.075, 7, 16)),
        darkWood,
        { thickness: 0.03 }
      );
      rim.rotation.y = Math.PI / 2;
      wheel.add(rim);
      for (let i = 0; i < 3; i++) {
        const spoke = createCartoonMesh(
          cachedGeom('cart_spoke', () => new THREE.BoxGeometry(0.06, 0.94, 0.06)),
          wood,
          { thickness: 0.018 }
        );
        spoke.rotation.x = (i * Math.PI) / 3;
        wheel.add(spoke);
      }
      const hub = createCartoonMesh(
        cachedGeom('cart_hub', () => new THREE.CylinderGeometry(0.13, 0.13, 0.12, 9)),
        0xd8a33a,
        { thickness: 0.02 }
      );
      hub.rotation.z = Math.PI / 2;
      wheel.add(hub);
      body.add(wheel);
      wheel.userData.noMerge = true;
      this._cartWheels.push(wheel);
    }

    // Lanterna acesa na frente da carroça e flâmula do bando na carga.
    const lanternPost = createCartoonMesh(
      cachedGeom('cart_lantern_post', () => new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6)),
      darkWood,
      { thickness: 0.016 }
    );
    lanternPost.position.set(0.52, 1.1, 0.42);
    body.add(lanternPost);
    const lantern = createCartoonMesh(
      cachedGeom('cart_lantern', () => new THREE.OctahedronGeometry(0.11, 0)),
      0xffc46b,
      { thickness: 0.018, emissive: 0xff9d2e, emissiveIntensity: 0.95 }
    );
    lantern.position.set(0.52, 1.48, 0.42);
    body.add(lantern);
    const cartFlagPole = createCartoonMesh(
      cachedGeom('cart_flag_pole', () => new THREE.CylinderGeometry(0.028, 0.028, 0.9, 6)),
      darkWood,
      { thickness: 0.014 }
    );
    cartFlagPole.position.set(-0.48, 1.55, -1.05);
    body.add(cartFlagPole);
    const cartFlag = createCartoonMesh(
      cachedGeom('cart_flag', () => new THREE.BoxGeometry(0.44, 0.28, 0.04)),
      0xc92c28,
      { thickness: 0.02 }
    );
    cartFlag.position.set(-0.48 + 0.24, 1.82, -1.05);
    body.add(cartFlag);
    this._flagMesh = cartFlag;
    const cartBarrel = createCartoonMesh(
      cachedGeom('cart_barrel', () => new THREE.CylinderGeometry(0.2, 0.22, 0.42, 9)),
      0x9b6633,
      { thickness: 0.028 }
    );
    cartBarrel.position.set(0.34, 1.02, -1.02);
    body.add(cartBarrel);

    const cargo = createCartoonMesh(
      cachedGeom('cart_cargo', () => new THREE.BoxGeometry(0.92, 0.42, 0.8)),
      0xb98a4e,
      { thickness: 0.035 }
    );
    cargo.position.set(0, 1.0, -0.95);
    body.add(cargo);

    // Varais ligando a carroça ao boi
    for (const side of [-1, 1]) {
      const shaft = createCartoonMesh(
        cachedGeom('cart_shaft', () => new THREE.CylinderGeometry(0.045, 0.045, 1.5, 6)),
        darkWood,
        { thickness: 0.02 }
      );
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(side * 0.34, 0.78, 0.95);
      body.add(shaft);
    }

    // Boi: corpo, cabeça, chifres, orelhas, pernas e rabo
    const ox = new THREE.Group();
    ox.position.set(0, 0, 1.55);
    body.add(ox);
    const oxBody = createCartoonMesh(
      cachedGeom('ox_body', () => new THREE.CapsuleGeometry(0.42, 0.75, 5, 9)),
      0xe8dcc8,
      { thickness: 0.045 }
    );
    oxBody.rotation.x = Math.PI / 2;
    oxBody.position.y = 0.82;
    ox.add(oxBody);
    const patch = createCartoonMesh(
      cachedGeom('ox_patch', () => new THREE.SphereGeometry(0.3, 8, 6)),
      0x8a5a36,
      { thickness: 0.02 }
    );
    patch.scale.set(1, 0.75, 1.2);
    patch.position.set(0.24, 0.95, -0.15);
    ox.add(patch);

    const oxHead = createCartoonMesh(
      cachedGeom('ox_head', () => new THREE.BoxGeometry(0.52, 0.55, 0.62)),
      0xf2e7d3,
      { thickness: 0.04 }
    );
    oxHead.position.set(0, 0.92, 0.78);
    ox.add(oxHead);
    const muzzle = createCartoonMesh(
      cachedGeom('ox_muzzle', () => new THREE.BoxGeometry(0.42, 0.3, 0.24)),
      0xd9a08a,
      { thickness: 0.03 }
    );
    muzzle.position.set(0, 0.76, 1.12);
    ox.add(muzzle);
    for (const side of [-1, 1]) {
      const horn = createCartoonMesh(
        cachedGeom('ox_horn', () => new THREE.ConeGeometry(0.07, 0.55, 6)),
        0xf7ead0,
        { thickness: 0.02 }
      );
      horn.position.set(side * 0.42, 1.28, 0.72);
      horn.rotation.z = side * -0.9;
      ox.add(horn);
      const ear = createCartoonMesh(
        cachedGeom('ox_ear', () => new THREE.SphereGeometry(0.14, 7, 5)),
        0xd9c4a3,
        { thickness: 0.02 }
      );
      ear.scale.set(1.3, 0.55, 0.8);
      ear.position.set(side * 0.36, 1.05, 0.66);
      ox.add(ear);
      for (const z of [-0.42, 0.42]) {
        const leg = createCartoonMesh(
          cachedGeom('ox_leg', () => new THREE.CapsuleGeometry(0.1, 0.42, 4, 6)),
          0xe8dcc8,
          { thickness: 0.028 }
        );
        leg.position.set(side * 0.26, 0.34, z);
        ox.add(leg);
      }
    }
    // Manta colorida listrada sobre o lombo do boi.
    const blanketColors = [PALETTE.red, PALETTE.gold, PALETTE.sky];
    blanketColors.forEach((color, i) => {
      const stripe = createCartoonMesh(
        cachedGeom('ox_blanket_stripe', () => new THREE.BoxGeometry(0.78, 0.07, 0.3)),
        color,
        { thickness: 0.018 }
      );
      stripe.position.set(0, 1.22 - Math.abs(i - 1) * 0.03, -0.32 + i * 0.3);
      ox.add(stripe);
    });
    // Olhos expressivos e argola no focinho.
    for (const side of [-1, 1]) {
      const eye = createCartoonMesh(
        cachedGeom('ox_eye', () => new THREE.SphereGeometry(0.065, 8, 6)),
        0x241610,
        { thickness: 0.012 }
      );
      eye.position.set(side * 0.27, 1.02, 1.02);
      ox.add(eye);
    }
    const noseRing = createCartoonMesh(
      cachedGeom('ox_nose_ring', () => new THREE.TorusGeometry(0.11, 0.025, 6, 12)),
      0xd8a33a,
      { thickness: 0.012 }
    );
    noseRing.position.set(0, 0.62, 1.24);
    ox.add(noseRing);
    // Coleira vermelha com sinos dourados que balançam na marcha.
    const collar = createCartoonMesh(
      cachedGeom('ox_collar', () => new THREE.TorusGeometry(0.4, 0.07, 7, 14)),
      0xc92c28,
      { thickness: 0.024 }
    );
    collar.position.set(0, 0.95, 0.48);
    collar.rotation.x = 0.25;
    ox.add(collar);
    for (const bx of [-0.24, 0, 0.24]) {
      const bell = createCartoonMesh(
        cachedGeom('ox_bell', () => new THREE.SphereGeometry(0.075, 8, 6)),
        0xf7cf47,
        { thickness: 0.014, emissive: 0xd49b1a, emissiveIntensity: 0.35 }
      );
      bell.position.set(bx, 0.58, 0.56);
      ox.add(bell);
    }
    // Rabo com tufo, balançando para espantar mosca.
    const tail = new THREE.Group();
    tail.position.set(0, 1.05, -0.72);
    const tailShaft = createCartoonMesh(
      cachedGeom('ox_tail', () => new THREE.CylinderGeometry(0.035, 0.028, 0.72, 6)),
      0xe8dcc8,
      { thickness: 0.016 }
    );
    tailShaft.position.y = -0.34;
    tail.add(tailShaft);
    const tailTuft = createCartoonMesh(
      cachedGeom('ox_tail_tuft', () => new THREE.ConeGeometry(0.09, 0.26, 7)),
      0x5c3c24,
      { thickness: 0.02 }
    );
    tailTuft.rotation.x = Math.PI;
    tailTuft.position.y = -0.78;
    tail.add(tailTuft);
    ox.add(tail);
    tail.userData.noMerge = true;
    this._oxTail = tail;
    // Almofadas da canga sobre o pescoço.
    for (const side of [-1, 1]) {
      const pad = createCartoonMesh(
        cachedGeom('ox_yoke_pad', () => new THREE.BoxGeometry(0.22, 0.12, 0.34)),
        0x9b6633,
        { thickness: 0.02 }
      );
      pad.position.set(side * 0.3, 1.12, 0.42);
      ox.add(pad);
    }

    const yoke = createCartoonMesh(
      cachedGeom('ox_yoke', () => new THREE.CylinderGeometry(0.06, 0.06, 1.05, 7)),
      darkWood,
      { thickness: 0.024 }
    );
    yoke.rotation.z = Math.PI / 2;
    yoke.position.set(0, 1.18, 0.42);
    ox.add(yoke);

    // Quatro cangaceiros sentados na carroça (descem quando ela é destruída)
    const riderPositions = [
      [-0.3, 0.15],
      [0.3, 0.15],
      [-0.3, -0.55],
      [0.3, -0.55],
    ];
    const scarfColors = [0xd93c2a, 0xe59c24, 0x2fa8c9, 0xd92626];
    riderPositions.forEach(([x, z], i) => {
      const rider = new THREE.Group();
      rider.position.set(x, 0.82, z);
      const torso = createCartoonMesh(
        cachedGeom('cart_rider_torso', () => new THREE.CylinderGeometry(0.17, 0.21, 0.34, 8)),
        0xffffff,
        { thickness: 0.03, map: getLeatherTexture('#8e5630') }
      );
      torso.position.y = 0.2;
      rider.add(torso);
      const scarf = createCartoonMesh(
        cachedGeom('cart_rider_scarf', () => new THREE.TorusGeometry(0.16, 0.05, 6, 9)),
        scarfColors[i],
        { thickness: 0.02 }
      );
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 0.38;
      rider.add(scarf);
      const head = createCartoonMesh(
        cachedGeom('cart_rider_head', () => new THREE.SphereGeometry(0.19, 10, 8)),
        0xffffff,
        { thickness: 0.032, map: getFaceTexture('cabra') }
      );
      head.position.y = 0.56;
      rider.add(head);
      const hat = createCartoonMesh(
        cachedGeom('cart_rider_hat_v4', () => new THREE.CylinderGeometry(0.24, 0.26, 0.05, 10)),
        0x6b3d1e,
        { thickness: 0.026 }
      );
      hat.position.y = 0.72;
      hat.rotation.x = -0.12;
      rider.add(hat);
      const riderBandolier = createCartoonMesh(
        cachedGeom('cart_rider_bandolier', () => new THREE.BoxGeometry(0.36, 0.07, 0.26)),
        0xcf9b3e,
        { thickness: 0.018 }
      );
      riderBandolier.position.y = 0.24;
      riderBandolier.rotation.z = 0.52;
      rider.add(riderBandolier);
      const riderStar = createCartoonMesh(
        cachedGeom('cart_rider_star', () => new THREE.OctahedronGeometry(0.05, 0)),
        0xf7cf47,
        { thickness: 0.012, emissive: 0xd49b1a, emissiveIntensity: 0.35 }
      );
      riderStar.position.set(0, 0.76, 0.28);
      rider.add(riderStar);
      const rifle = createCartoonMesh(
        cachedGeom('cart_rider_rifle', () => new THREE.BoxGeometry(0.06, 0.08, 0.5)),
        0x343130,
        { thickness: 0.016 }
      );
      rifle.position.set(0.2, 0.3, 0.18);
      rider.add(rifle);
      body.add(rider);
      this._cartRiders.push(rider);
    });

    const slowRing = new THREE.Mesh(
      cachedGeom('slow_ring', () => {
        const g = new THREE.RingGeometry(0.34, 0.48, 14);
        g.rotateX(-Math.PI / 2);
        return g;
      }),
      new THREE.MeshBasicMaterial({
        color: 0x45e0cf,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    slowRing.scale.setScalar(2.1);
    slowRing.position.y = 0.05;
    slowRing.visible = false;
    root.add(slowRing);
    this._slowRing = slowRing;

    this._bodyGroup = body;
    this._scaleBase = 1;
    this._bodyBaseScale = { x: 1, y: 1, z: 1 };
    for (const rider of this._cartRiders) mergeStaticChildren(rider);
    mergeStaticChildren(body, { recursive: true });
    return root;
  }

  _buildHealthBar() {
    const width = this.isBoss || this.typeId === 'carro_boi' ? 1.42 : 0.82;
    const height = this.isBoss ? 0.16 : 0.11;

    const group = new THREE.Group();
    group.position.y = this.isRegionalBoss
      ? 2.75
      : this.isBoss
        ? 2.38
        : this.typeId === 'carro_boi'
          ? 2.15
          : 1.66;

    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 0.08, height + 0.06),
      new THREE.MeshBasicMaterial({ color: PALETTE.ink, side: THREE.DoubleSide })
    );
    group.add(bg);

    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        color: this.isBoss ? STATE_COLORS.hpLow : STATE_COLORS.hpGood,
        side: THREE.DoubleSide,
      })
    );
    fill.position.z = 0.005;
    group.add(fill);

    this.mesh.add(group);
    this._hpBarGroup = group;
    this._hpFill = fill;
    this._hpBarWidth = width;
    this._hpBarGroup.visible = this.isBoss || this.typeId === 'carro_boi';
  }

  _buildManualTargetMarker() {
    const radius = this.isBoss || this.typeId === 'carro_boi' ? 0.95 : 0.62;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.09, 40),
      new THREE.MeshBasicMaterial({
        color: 0xff2e63,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.045;
    ring.visible = false;
    ring.renderOrder = 20;
    this.mesh.add(ring);
    this._manualTargetMarker = ring;
  }

  setManualTargetVisual(on) {
    if (this._manualTargetMarker) this._manualTargetMarker.visible = Boolean(on);
  }

  updateHealthBarVisual(camera) {
    if (!this._hpBarGroup) return;
    if (this.hp < this.maxHp || this.isBoss) {
      this._hpBarGroup.visible = true;
    }
    if (!this._hpBarGroup.visible) return;
    if (camera) this._hpBarGroup.quaternion.copy(camera.quaternion);

    const ratio = Math.max(0, Math.min(1, this.hp / this.maxHp));
    this._hpFill.scale.x = Math.max(0.001, ratio);
    this._hpFill.position.x = -((1 - ratio) * this._hpBarWidth) / 2;

    if (this.shieldHp > 0) {
      this._hpFill.material.color.setHex(STATE_COLORS.shield);
    } else if (this.isBoss) {
      this._hpFill.material.color.setHex(STATE_COLORS.hpLow);
    } else if (ratio > 0.5) {
      this._hpFill.material.color.setHex(STATE_COLORS.hpGood);
    } else if (ratio > 0.25) {
      this._hpFill.material.color.setHex(STATE_COLORS.hpMid);
    } else {
      this._hpFill.material.color.setHex(STATE_COLORS.hpLow);
    }
  }

  takeDamage(rawAmount, { damageType = 'ballistic', armorPierce = 0 } = {}) {
    if (!this.alive) return { dealt: 0, absorbedByShield: false };

    let amount = rawAmount;
    const effectiveArmor = Math.max(0, this.armor * (1 - Math.min(1, armorPierce)));
    amount *= 1 - effectiveArmor;

    if (damageType === 'ballistic' && this.ballisticResist > 0) {
      amount *= 1 - this.ballisticResist;
    }
    if (this.damageResist[damageType]) amount *= 1 - this.damageResist[damageType];
    if (this.damageVuln[damageType]) amount *= this.damageVuln[damageType];
    amount = Math.max(1, amount);

    let absorbedByShield = false;
    if (this.shieldHp > 0) {
      absorbedByShield = true;
      const absorbed = Math.min(this.shieldHp, amount);
      this.shieldHp -= absorbed;
      amount -= absorbed;
      if (this.shieldHp <= 0) {
        this.shieldHp = 0;
        this.shieldTimer = 0;
        if (this._shieldBubble) this._shieldBubble.visible = false;
      }
    }

    if (amount > 0) {
      this.hp -= amount;
    }
    this._hitFlashTimer = 0.11;

    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
    }
    return { dealt: amount, absorbedByShield };
  }

  applySlow(factor, duration) {
    const effective = Math.min(0.8, factor * (1 - this.slowResistance) * this.slowVulnerability);
    if (effective >= this.slowFactor) {
      this.slowFactor = effective;
      this.slowTimer = Math.max(this.slowTimer, duration);
    } else {
      this.slowTimer = Math.max(this.slowTimer, duration * 0.6);
    }
  }

  applyStun(duration) {
    const effective = duration * (1 - this.slowResistance * 0.7);
    this.stunTimer = Math.max(this.stunTimer, effective);
  }

  applyBurn(dps, duration) {
    this.burnDps = Math.max(this.burnDps, dps);
    this.burnTimer = Math.max(this.burnTimer, duration);
  }

  applyBleed(dps, duration) {
    this.bleedDps = Math.max(this.bleedDps, dps);
    this.bleedTimer = Math.max(this.bleedTimer, duration);
  }

  applyHaste(bonus, duration) {
    this.hasteBonus = Math.max(this.hasteBonus, bonus);
    this.hasteTimer = Math.max(this.hasteTimer, duration);
  }

  heal(amount) {
    if (!this.alive) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  update(dt, pathSystem, allEnemies, vfxSystem, eventBus) {
    if (!this.alive) return;
    if (this.isBoss && this.bossProfile) {
      const phase = bossPhaseForHp(this.bossProfile, this.hp, this.maxHp);
      if (phase && phase.id !== this.bossPhase?.id) {
        this.bossPhase = phase;
        this.armor = Math.min(0.68, this._baseArmor + phase.armorBonus);
        this.applyHaste(phase.speedBonus, 9999);
        if (phase.shieldFraction) {
          this.shieldHp = Math.max(this.shieldHp, Math.round(this.maxHp * phase.shieldFraction));
          this.maxShieldHp = Math.max(this.maxShieldHp, this.shieldHp);
          this.shieldTimer = 9999;
          if (this._shieldBubble) this._shieldBubble.visible = true;
        }
        eventBus?.emit('boss:phase', { enemy: this, phase, bossName: this.name });
        eventBus?.emit('ui:toast', {
          message: `💀 ${this.name} entrou em ${phase.name}!`,
          type: 'boss',
        });
      }
    }
    this._animTime += dt;

    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.takeDamage(this.burnDps * dt, { damageType: 'explosive', armorPierce: 0.5 });
      if (!this.alive) return;
    }
    if (this.bleedTimer > 0) {
      this.bleedTimer = Math.max(0, this.bleedTimer - dt);
      this.takeDamage(this.bleedDps * dt, { damageType: 'pierce', armorPierce: 0.8 });
      if (!this.alive) return;
    }

    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
      if (this.slowTimer === 0) this.slowFactor = 0;
    }
    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
    }
    if (this.hasteTimer > 0) {
      this.hasteTimer = Math.max(0, this.hasteTimer - dt);
      if (this.hasteTimer === 0) this.hasteBonus = 0;
    }
    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldTimer === 0) {
        this.shieldHp = 0;
        if (this._shieldBubble) this._shieldBubble.visible = false;
      }
    }

    if (this.healAura && allEnemies) {
      this._healAuraTimer -= dt;
      if (this._healAuraTimer <= 0) {
        this._healAuraTimer = this.healAura.cooldown;
        for (const ally of allEnemies) {
          if (!ally.alive || ally === this || ally.hp >= ally.maxHp) continue;
          const d = Math.hypot(
            ally.mesh.position.x - this.mesh.position.x,
            ally.mesh.position.z - this.mesh.position.z
          );
          if (d <= this.healAura.radius) {
            ally.heal(ally.maxHp * this.healAura.fractionPerSec * this.healAura.cooldown);
          }
        }
        vfxSystem?.spawnRing?.(this.mesh.position.x, this.mesh.position.z, 1.2, 0x4cd964, 0.4);
      }
    }

    if (this.isRegionalBoss && this.ability && this.progress > 0.08 && this.progress < 0.92) {
      this.abilityCooldown -= dt;
      if (this.abilityCooldown <= 0) {
        this._triggerRegionalAbility(allEnemies, vfxSystem, eventBus);
        this.abilityCooldown = this.ability.cooldown;
      }
    }

    const zone = pathSystem.getTerrainZone(this.routeIndex, this.progress);
    let effectiveSlow = this.slowFactor;
    let terrainSpeedMult = 1.0;
    if (zone === 'gravel') terrainSpeedMult = 1.18;
    else if (zone === 'mud') effectiveSlow *= 0.75;

    const currentSpeed =
      this.stunTimer > 0
        ? 0
        : this.baseSpeed * (1 - effectiveSlow) * (1 + this.hasteBonus) * terrainSpeedMult;

    const routeLen = pathSystem.getLength(this.routeIndex);
    this.progress += (currentSpeed * dt) / routeLen;

    if (this.progress >= 1) {
      this.progress = 1;
      this.reachedVillage = true;
      this.alive = false;
      return;
    }

    const sample = pathSystem.sample(this.routeIndex, this.progress);
    this.mesh.position.set(sample.x, 0, sample.z);
    this.mesh.rotation.y = sample.yaw;

    // Animação articulada de pernas, braços, marcha e estandarte!
    const speedRatio = currentSpeed / Math.max(0.5, this.baseSpeed);
    const stride =
      this.stunTimer > 0
        ? 0
        : Math.sin(this._animTime * (8.5 + speedRatio * 3.0) + this._walkPhase);
    if (this._legL && this._legR) {
      this._legL.rotation.x = stride * 0.62;
      this._legR.rotation.x = -stride * 0.62;
    }
    if (this._armL && this._armR) {
      this._armL.rotation.x = -stride * 0.45;
      if (this.typeId !== 'rifle') {
        this._armR.rotation.x = stride * 0.45 - 0.15;
      }
    }
    if (this._cartWheels) {
      for (const wheel of this._cartWheels) wheel.rotation.x -= currentSpeed * dt * 1.9;
      this._cartRiders?.forEach((rider, i) => {
        rider.position.y = 0.82 + Math.abs(Math.sin(this._animTime * 5 + i * 1.7)) * 0.035;
      });
    }
    if (this._flagMesh) {
      this._flagMesh.rotation.y = Math.sin(this._animTime * 6 + this._walkPhase) * 0.22;
    }
    if (this._scarfTail) {
      this._scarfTail.rotation.x = 0.35 + Math.sin(this._animTime * 7 + this._walkPhase) * 0.18;
    }
    if (this._capeMesh) {
      this._capeMesh.rotation.x = 0.16 + Math.sin(this._animTime * 5 + this._walkPhase) * 0.08;
    }
    if (this._oxTail) {
      this._oxTail.rotation.z = Math.sin(this._animTime * 3.4 + this._walkPhase) * 0.5;
    }
    if (this._hatGroup) {
      this._hatGroup.rotation.x =
        -0.2 + Math.sin(this._animTime * 7.5 + this._walkPhase) * 0.045 * speedRatio;
      this._hatGroup.rotation.z = stride * 0.05;
    }
    if (this._headGroup) {
      const blinkCycle = (this._animTime + this._walkPhase) % 3.7;
      this._headGroup.scale.set(1, blinkCycle < 0.08 && !prefersReducedMotion() ? 0.84 : 1, 1);
      this._headGroup.rotation.y = Math.sin(this._animTime * 2.2 + this._walkPhase) * 0.06;
    }
    this._footDustTimer = (this._footDustTimer || 0) - dt;
    if (currentSpeed > 0.2 && this._footDustTimer <= 0 && vfxSystem?.spawnFootDust) {
      this._footDustTimer = this.isBoss ? 0.16 : 0.24;
      vfxSystem.spawnFootDust(this.mesh.position.x, this.mesh.position.z, this.isBoss);
    }

    if (this._bodyGroup) {
      const reduced = prefersReducedMotion();
      const pop = reduced ? 1 : popScale(this._animTime, 0.28, 0.13);
      const base = this._bodyBaseScale || {
        x: this._scaleBase,
        y: this._scaleBase,
        z: this._scaleBase,
      };
      this._bodyGroup.position.y = Math.abs(stride) * 0.09 * this._scaleBase;
      this._bodyGroup.rotation.z = stride * 0.065;
      // Inclina para a marcha (mais nos corredores) sem esconder a arma.
      this._bodyGroup.rotation.x =
        this.stunTimer > 0 || reduced ? 0 : Math.min(0.14, 0.045 + speedRatio * 0.035);

      if (this._hitFlashTimer > 0) {
        this._hitFlashTimer = Math.max(0, this._hitFlashTimer - dt);
        const squash = 1 + (this._hitFlashTimer / 0.11) * 0.15;
        this._bodyGroup.scale.set(
          base.x * squash * pop,
          (base.y / squash) * pop,
          base.z * squash * pop
        );
      } else {
        this._bodyGroup.scale.set(base.x * pop, base.y * pop, base.z * pop);
      }
    }

    if (this._slowRing) {
      this._slowRing.visible = this.slowTimer > 0 || this.stunTimer > 0;
    }
    if (this._shieldBubble && this._shieldBubble.visible) {
      this._shieldBubble.scale.setScalar(1 + Math.sin(this._animTime * 8) * 0.05);
    }
  }

  _triggerRegionalAbility(allEnemies, vfxSystem, eventBus) {
    const ab = this.ability;
    const pos = this.mesh.position;

    if (ab.id === 'shield') {
      this.maxShieldHp = Math.round(this.maxHp * ab.shieldFraction);
      this.shieldHp = this.maxShieldHp;
      this.shieldTimer = ab.duration;
      if (this._shieldBubble) this._shieldBubble.visible = true;
      vfxSystem?.spawnRing(pos.x, pos.z, 1.9, ab.color, 0.5);
    } else if (ab.id === 'haste') {
      this.applyHaste(ab.speedBonus * 0.6, ab.duration);
      for (const ally of allEnemies) {
        if (!ally.alive) continue;
        const d = Math.hypot(ally.mesh.position.x - pos.x, ally.mesh.position.z - pos.z);
        if (d <= ab.radius) ally.applyHaste(ab.speedBonus, ab.duration);
      }
      vfxSystem?.spawnRing(pos.x, pos.z, ab.radius, ab.color, 0.6);
    } else if (ab.id === 'heal') {
      for (const ally of allEnemies) {
        if (!ally.alive) continue;
        const d = Math.hypot(ally.mesh.position.x - pos.x, ally.mesh.position.z - pos.z);
        if (d <= ab.radius) ally.heal(ally.maxHp * ab.healFraction);
      }
      vfxSystem?.spawnRing(pos.x, pos.z, ab.radius, ab.color, 0.65);
    }

    eventBus?.emit('boss:ability', {
      bossName: this.name,
      abilityName: ab.name,
      abilityId: ab.id,
    });
  }

  dispose(scene) {
    if (this.mesh && scene) scene.remove(this.mesh);
    if (this._hpFill) {
      this._hpFill.geometry.dispose();
      this._hpFill.material.dispose();
    }
  }
}
