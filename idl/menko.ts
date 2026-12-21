/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/menko.json`.
 */
export type Menko = {
  "address": "FpMg7neoTEQGmwXP4kYzgBMPUdGSCN23xqLM4DMr6314",
  "metadata": {
    "name": "menko",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "abandon",
      "docs": [
        "Void a battle that stopped moving on the ER (VRF or oracle outage), so it can be",
        "committed back and every entry refunded on Solana. Anyone can call it."
      ],
      "discriminator": [
        178,
        197,
        165,
        227,
        2,
        78,
        181,
        194
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "battle",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "addBot",
      "docs": [
        "Fill an empty seat with an open bot. The creator pays the seat and owns its winnings.",
        "The bot pulls from the same VRF draw as everyone else: no edge, fully visible."
      ],
      "discriminator": [
        33,
        251,
        240,
        162,
        159,
        44,
        51,
        74
      ],
      "accounts": [
        {
          "name": "player",
          "writable": true,
          "signer": true
        },
        {
          "name": "battle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  116,
                  116,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "battle.creator",
                "account": "battle"
              },
              {
                "kind": "account",
                "path": "battle.seed",
                "account": "battle"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "battle"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "seat",
          "type": "u8"
        }
      ]
    },
    {
      "name": "cancelBattle",
      "docs": [
        "Cancel a battle that never filled, or refund one voided on the ER: every entry goes back.",
        "The creator can cancel any time while open; anyone can after OPEN_TIMEOUT_SECS.",
        "Remaining accounts: the owner of every seat, in seat order (writable)."
      ],
      "discriminator": [
        234,
        61,
        97,
        187,
        97,
        170,
        101,
        141
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "battle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  116,
                  116,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "battle.creator",
                "account": "battle"
              },
              {
                "kind": "account",
                "path": "battle.seed",
                "account": "battle"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "battle"
              }
            ]
          }
        },
        {
          "name": "creator",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "createBattle",
      "docs": [
        "Open a battle on a pack and take seat 0. The entry goes into the battle's vault."
      ],
      "discriminator": [
        2,
        249,
        54,
        216,
        42,
        99,
        187,
        102
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true
        },
        {
          "name": "pack"
        },
        {
          "name": "battle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  116,
                  116,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "creator"
              },
              {
                "kind": "arg",
                "path": "seed"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "battle"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "seed",
          "type": "u64"
        },
        {
          "name": "seatCount",
          "type": "u8"
        },
        {
          "name": "rounds",
          "type": "u8"
        },
        {
          "name": "mode",
          "type": "u8"
        },
        {
          "name": "teams",
          "type": "u8"
        }
      ]
    },
    {
      "name": "createPack",
      "docs": [
        "Publish a pack. Packs are immutable: new odds mean a new pack (new version)."
      ],
      "discriminator": [
        44,
        61,
        245,
        51,
        98,
        247,
        57,
        174
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "pack",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  97,
                  99,
                  107
                ]
              },
              {
                "kind": "account",
                "path": "authority"
              },
              {
                "kind": "arg",
                "path": "name"
              },
              {
                "kind": "arg",
                "path": "version"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "name",
          "type": {
            "array": [
              "u8",
              24
            ]
          }
        },
        {
          "name": "version",
          "type": "u16"
        },
        {
          "name": "priceLamports",
          "type": "u64"
        },
        {
          "name": "items",
          "type": {
            "vec": {
              "defined": {
                "name": "packItem"
              }
            }
          }
        }
      ]
    },
    {
      "name": "delegateBattle",
      "docs": [
        "Move a full battle into the Ephemeral Rollup. Anyone can call it."
      ],
      "discriminator": [
        62,
        10,
        250,
        88,
        180,
        36,
        120,
        74
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "bufferBattle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  117,
                  102,
                  102,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "battle"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                220,
                37,
                74,
                169,
                139,
                25,
                36,
                29,
                172,
                205,
                169,
                31,
                111,
                32,
                234,
                91,
                46,
                19,
                41,
                128,
                242,
                89,
                107,
                113,
                137,
                94,
                39,
                93,
                121,
                19,
                146,
                35
              ]
            }
          }
        },
        {
          "name": "delegationRecordBattle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "battle"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "delegationMetadataBattle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110,
                  45,
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "battle"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "battle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  116,
                  116,
                  108,
                  101
                ]
              },
              {
                "kind": "arg",
                "path": "creator"
              },
              {
                "kind": "arg",
                "path": "seed"
              }
            ]
          }
        },
        {
          "name": "ownerProgram",
          "address": "FpMg7neoTEQGmwXP4kYzgBMPUdGSCN23xqLM4DMr6314"
        },
        {
          "name": "delegationProgram",
          "address": "DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "creator",
          "type": "pubkey"
        },
        {
          "name": "seed",
          "type": "u64"
        }
      ]
    },
    {
      "name": "joinBattle",
      "docs": [
        "Take an empty seat."
      ],
      "discriminator": [
        126,
        0,
        69,
        130,
        127,
        145,
        54,
        100
      ],
      "accounts": [
        {
          "name": "player",
          "writable": true,
          "signer": true
        },
        {
          "name": "battle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  116,
                  116,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "battle.creator",
                "account": "battle"
              },
              {
                "kind": "account",
                "path": "battle.seed",
                "account": "battle"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "battle"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "seat",
          "type": "u8"
        }
      ]
    },
    {
      "name": "openMarket",
      "docs": [
        "Open the slam window: snapshot every card's live price. Bots slam right away, with the",
        "card and direction taken from the last round's VRF output, so nobody steers them.",
        "Remaining accounts: the oracle feed of each asset in the pack (any order)."
      ],
      "discriminator": [
        116,
        19,
        123,
        75,
        217,
        244,
        69,
        44
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "battle",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "payout",
      "docs": [
        "After the result is committed back to Solana: pay the winners from the vault.",
        "Remaining accounts: the owner of every seat, in seat order (writable)."
      ],
      "discriminator": [
        149,
        140,
        194,
        236,
        174,
        189,
        6,
        239
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "battle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  116,
                  116,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "battle.creator",
                "account": "battle"
              },
              {
                "kind": "account",
                "path": "battle.seed",
                "account": "battle"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "battle"
              }
            ]
          }
        },
        {
          "name": "creator",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "processUndelegation",
      "discriminator": [
        196,
        28,
        41,
        206,
        48,
        37,
        51,
        167
      ],
      "accounts": [
        {
          "name": "baseAccount",
          "writable": true
        },
        {
          "name": "buffer",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  117,
                  110,
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  101,
                  45,
                  98,
                  117,
                  102,
                  102,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "baseAccount"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                181,
                183,
                0,
                225,
                242,
                87,
                58,
                192,
                204,
                6,
                34,
                1,
                52,
                74,
                207,
                151,
                184,
                53,
                6,
                235,
                140,
                229,
                25,
                152,
                204,
                98,
                126,
                24,
                147,
                128,
                167,
                62
              ]
            }
          }
        },
        {
          "name": "payer",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "accountSeeds",
          "type": {
            "vec": "bytes"
          }
        }
      ]
    },
    {
      "name": "react",
      "docs": [
        "Live reactions from players and spectators: free and instant on the ER."
      ],
      "discriminator": [
        30,
        51,
        119,
        72,
        84,
        37,
        204,
        207
      ],
      "accounts": [
        {
          "name": "who",
          "signer": true
        },
        {
          "name": "battle",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "emoji",
          "type": "u8"
        }
      ]
    },
    {
      "name": "requestRound",
      "docs": [
        "Ask MagicBlock VRF for the next round's pulls. Anyone can call it (players,",
        "spectators, a crank): it only works when the next round is due."
      ],
      "discriminator": [
        142,
        76,
        171,
        24,
        188,
        189,
        193,
        235
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "battle",
          "writable": true
        },
        {
          "name": "oracleQueue",
          "writable": true,
          "address": "5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc"
        },
        {
          "name": "programIdentity",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  100,
                  101,
                  110,
                  116,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "vrfProgram",
          "address": "Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz"
        },
        {
          "name": "slotHashes",
          "address": "SysvarS1otHashes111111111111111111111111111"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "clientSeed",
          "type": "u8"
        }
      ]
    },
    {
      "name": "ringBell",
      "docs": [
        "Ring the bell: value every card at the live price and pick the winners.",
        "Remaining accounts: the oracle feed of each asset in the pack (any order)."
      ],
      "discriminator": [
        21,
        87,
        18,
        42,
        178,
        204,
        151,
        78
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "battle",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "roundCallback",
      "docs": [
        "VRF callback: deal one card to every seat for this round."
      ],
      "discriminator": [
        112,
        170,
        163,
        213,
        253,
        109,
        239,
        101
      ],
      "accounts": [
        {
          "name": "vrfProgramIdentity",
          "docs": [
            "Scoped VRF identity PDA, bound to this program. Its presence as a signer proves",
            "the callback was issued by the VRF program for this program."
          ],
          "signer": true,
          "address": "HAVt1jCdWpPJnaJQRUiKgZefat6vrP2APwhmzjXjGA94"
        },
        {
          "name": "battle",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "randomness",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "round",
          "type": "u8"
        },
        {
          "name": "nonce",
          "type": "u8"
        }
      ]
    },
    {
      "name": "setSession",
      "docs": [
        "Let a key kept in the player's browser slam for this seat, so a wallet signs once to sit",
        "down and never again. Only the seat's owner can set it, and only before the table is delegated."
      ],
      "discriminator": [
        156,
        135,
        126,
        111,
        184,
        206,
        194,
        141
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true
        },
        {
          "name": "battle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  97,
                  116,
                  116,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "battle.creator",
                "account": "battle"
              },
              {
                "kind": "account",
                "path": "battle.seed",
                "account": "battle"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "seat",
          "type": "u8"
        },
        {
          "name": "session",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "settle",
      "docs": [
        "Commit the finished (or voided) battle back to Solana and release it from the ER."
      ],
      "discriminator": [
        175,
        42,
        185,
        87,
        144,
        131,
        102,
        212
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "battle",
          "writable": true
        },
        {
          "name": "magicProgram",
          "address": "Magic11111111111111111111111111111111111111"
        },
        {
          "name": "magicContext",
          "writable": true,
          "address": "MagicContext1111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "slam",
      "docs": [
        "The player's move: slam one of your cards and call its price up or down. From this",
        "moment its move counts SLAM_BOOST times. One slam per seat, and it can't be undone.",
        "Remaining accounts: the oracle feed of the slammed card's asset."
      ],
      "discriminator": [
        180,
        66,
        199,
        254,
        45,
        138,
        180,
        54
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "battle",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "seat",
          "type": "u8"
        },
        {
          "name": "card",
          "type": "u8"
        },
        {
          "name": "direction",
          "type": "u8"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "battle",
      "discriminator": [
        81,
        148,
        121,
        71,
        63,
        166,
        116,
        24
      ]
    },
    {
      "name": "pack",
      "discriminator": [
        244,
        192,
        97,
        212,
        134,
        91,
        198,
        200
      ]
    },
    {
      "name": "vault",
      "discriminator": [
        211,
        8,
        232,
        43,
        2,
        152,
        117,
        119
      ]
    }
  ],
  "events": [
    {
      "name": "bellRung",
      "discriminator": [
        48,
        5,
        119,
        174,
        235,
        88,
        206,
        242
      ]
    },
    {
      "name": "paid",
      "discriminator": [
        240,
        193,
        17,
        238,
        238,
        210,
        129,
        235
      ]
    },
    {
      "name": "roundDrawn",
      "discriminator": [
        147,
        89,
        5,
        223,
        177,
        229,
        18,
        87
      ]
    },
    {
      "name": "slammed",
      "discriminator": [
        179,
        78,
        164,
        47,
        175,
        2,
        232,
        149
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "badPack",
      "msg": "Pack needs 1 to 12 items, each with a weight and an amount"
    },
    {
      "code": 6001,
      "name": "unknownAsset",
      "msg": "Unknown asset"
    },
    {
      "code": 6002,
      "name": "badBattleConfig",
      "msg": "Battle needs 2 to 4 seats and 1 to 5 rounds"
    },
    {
      "code": 6003,
      "name": "badTeams",
      "msg": "2v2 needs exactly 4 seats"
    },
    {
      "code": 6004,
      "name": "seatTaken",
      "msg": "That seat is taken or does not exist"
    },
    {
      "code": 6005,
      "name": "alreadySeated",
      "msg": "You already have a seat in this battle"
    },
    {
      "code": 6006,
      "name": "notCreator",
      "msg": "Only the creator can do this"
    },
    {
      "code": 6007,
      "name": "wrongStage",
      "msg": "The battle is not in the right stage for this"
    },
    {
      "code": 6008,
      "name": "tooEarly",
      "msg": "Too early for that"
    },
    {
      "code": 6009,
      "name": "drawInFlight",
      "msg": "A draw is already in flight"
    },
    {
      "code": 6010,
      "name": "unexpectedDraw",
      "msg": "This draw result is not the one we asked for"
    },
    {
      "code": 6011,
      "name": "wrongPriceFeed",
      "msg": "Wrong price feed account"
    },
    {
      "code": 6012,
      "name": "badPriceData",
      "msg": "Price feed data is not usable"
    },
    {
      "code": 6013,
      "name": "stalePrice",
      "msg": "Price is too old"
    },
    {
      "code": 6014,
      "name": "missingPriceFeed",
      "msg": "A price feed for one of the pack's assets is missing"
    },
    {
      "code": 6015,
      "name": "mathOverflow",
      "msg": "Math overflow"
    },
    {
      "code": 6016,
      "name": "badSeatAccounts",
      "msg": "Seat owner accounts are missing or out of order"
    },
    {
      "code": 6017,
      "name": "badSlam",
      "msg": "Only the seat's player can slam, once, on a card they hold"
    },
    {
      "code": 6018,
      "name": "unknownValidator",
      "msg": "Battles can only be delegated to a MagicBlock validator"
    },
    {
      "code": 6019,
      "name": "cannotCancel",
      "msg": "Battle cannot be cancelled yet"
    },
    {
      "code": 6020,
      "name": "notSeatOwner",
      "msg": "Only the player in this seat can do that"
    }
  ],
  "types": [
    {
      "name": "battle",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "seed",
            "type": "u64"
          },
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "pack",
            "type": "pubkey"
          },
          {
            "name": "packVersion",
            "type": "u16"
          },
          {
            "name": "entryLamports",
            "type": "u64"
          },
          {
            "name": "mode",
            "type": "u8"
          },
          {
            "name": "teams",
            "type": "u8"
          },
          {
            "name": "seatCount",
            "type": "u8"
          },
          {
            "name": "rounds",
            "type": "u8"
          },
          {
            "name": "joined",
            "type": "u8"
          },
          {
            "name": "status",
            "type": "u8"
          },
          {
            "name": "seats",
            "docs": [
              "Seat owners. A bot seat is owned (and paid for) by the creator."
            ],
            "type": {
              "array": [
                "pubkey",
                4
              ]
            }
          },
          {
            "name": "isBot",
            "type": {
              "array": [
                "bool",
                4
              ]
            }
          },
          {
            "name": "itemCount",
            "docs": [
              "Snapshot of the pack's odds at creation: they cannot change mid-battle."
            ],
            "type": "u8"
          },
          {
            "name": "totalWeight",
            "type": "u32"
          },
          {
            "name": "items",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "packItem"
                  }
                },
                12
              ]
            }
          },
          {
            "name": "pulls",
            "docs": [
              "pulls[seat][round] = item index, NO_PULL if not drawn yet."
            ],
            "type": {
              "array": [
                {
                  "array": [
                    "u8",
                    5
                  ]
                },
                4
              ]
            }
          },
          {
            "name": "round",
            "docs": [
              "Completed rounds."
            ],
            "type": "u8"
          },
          {
            "name": "vrfPending",
            "docs": [
              "0 = no request in flight, otherwise the round number + 1 being drawn."
            ],
            "type": "u8"
          },
          {
            "name": "vrfNonce",
            "type": "u8"
          },
          {
            "name": "vrfRequestedAt",
            "type": "i64"
          },
          {
            "name": "randomness",
            "docs": [
              "Last VRF output per round (for the verify page)."
            ],
            "type": {
              "array": [
                {
                  "array": [
                    "u8",
                    32
                  ]
                },
                5
              ]
            }
          },
          {
            "name": "nextAt",
            "type": "i64"
          },
          {
            "name": "bellAt",
            "type": "i64"
          },
          {
            "name": "openPrices",
            "docs": [
              "Prices per pack item asset at the start of the market minute and at the bell."
            ],
            "type": {
              "array": [
                "i64",
                12
              ]
            }
          },
          {
            "name": "bellPrices",
            "type": {
              "array": [
                "i64",
                12
              ]
            }
          },
          {
            "name": "values",
            "docs": [
              "Final value per seat, in micro-USD."
            ],
            "type": {
              "array": [
                "u64",
                4
              ]
            }
          },
          {
            "name": "winnerMask",
            "docs": [
              "Bit i set = seat i shares the pot."
            ],
            "type": "u8"
          },
          {
            "name": "reactions",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "reaction"
                  }
                },
                8
              ]
            }
          },
          {
            "name": "reactionSeq",
            "type": "u32"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "lastProgressAt",
            "docs": [
              "Last time the battle moved forward on the ER (for the abandon timeout)."
            ],
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          },
          {
            "name": "slams",
            "docs": [
              "One slam per seat."
            ],
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "slam"
                  }
                },
                4
              ]
            }
          },
          {
            "name": "sessions",
            "docs": [
              "Optional session key per seat. It can slam for the seat and nothing else: entries,",
              "refunds and winnings only ever move to and from the seat owner."
            ],
            "type": {
              "array": [
                "pubkey",
                4
              ]
            }
          }
        ]
      }
    },
    {
      "name": "bellRung",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "battle",
            "type": "pubkey"
          },
          {
            "name": "values",
            "type": {
              "array": [
                "u64",
                4
              ]
            }
          },
          {
            "name": "winnerMask",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "pack",
      "docs": [
        "A pack design. Immutable once created: a change means a new pack (new version)."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "name",
            "type": {
              "array": [
                "u8",
                24
              ]
            }
          },
          {
            "name": "version",
            "type": "u16"
          },
          {
            "name": "priceLamports",
            "docs": [
              "Price of one seat, in lamports."
            ],
            "type": "u64"
          },
          {
            "name": "itemCount",
            "type": "u8"
          },
          {
            "name": "totalWeight",
            "type": "u32"
          },
          {
            "name": "items",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "packItem"
                  }
                },
                12
              ]
            }
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "packItem",
      "docs": [
        "One possible card in a pack: an amount of a real asset, with a draw weight."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "asset",
            "docs": [
              "Index into `ASSETS`."
            ],
            "type": "u8"
          },
          {
            "name": "rarity",
            "docs": [
              "0 common, 1 rare, 2 epic, 3 legendary (display only)."
            ],
            "type": "u8"
          },
          {
            "name": "weight",
            "docs": [
              "Relative draw weight (> 0)."
            ],
            "type": "u16"
          },
          {
            "name": "qtyNano",
            "docs": [
              "Amount of the asset, in nano-units (1e-9 of one token)."
            ],
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "paid",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "battle",
            "type": "pubkey"
          },
          {
            "name": "winnerMask",
            "type": "u8"
          },
          {
            "name": "share",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "reaction",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "who",
            "type": "pubkey"
          },
          {
            "name": "emoji",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "roundDrawn",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "battle",
            "type": "pubkey"
          },
          {
            "name": "round",
            "type": "u8"
          },
          {
            "name": "pulls",
            "type": {
              "array": [
                "u8",
                4
              ]
            }
          }
        ]
      }
    },
    {
      "name": "slam",
      "docs": [
        "The one move each seat makes in the slam window: pick a card, call its price up or down."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "card",
            "docs": [
              "Which of the seat's cards (round index)."
            ],
            "type": "u8"
          },
          {
            "name": "dir",
            "docs": [
              "`dir::NONE` until the seat slams."
            ],
            "type": "u8"
          },
          {
            "name": "price",
            "docs": [
              "Oracle price when the card was slammed."
            ],
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "slammed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "battle",
            "type": "pubkey"
          },
          {
            "name": "seat",
            "type": "u8"
          },
          {
            "name": "card",
            "type": "u8"
          },
          {
            "name": "direction",
            "type": "u8"
          },
          {
            "name": "price",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "vault",
      "docs": [
        "Holds every entry. Lives on Solana and is never delegated."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "battle",
            "type": "pubkey"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ]
};
