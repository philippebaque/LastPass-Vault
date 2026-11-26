use rand::seq::{IndexedRandom, SliceRandom};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PasswordGenOptions {
    pub length: usize,
    pub uppercase: bool,
    pub lowercase: bool,
    pub digits: bool,
    pub symbols: bool,
    pub avoid_ambiguous: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GeneratedPassword {
    pub password: String,
    pub entropy_bits: f64,
    pub strength_label: String,
    pub strength_score: u8,
}

const UPPER: &str = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const UPPER_CLEAR: &str = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER: &str = "abcdefghijklmnopqrstuvwxyz";
const LOWER_CLEAR: &str = "abcdefghijkmnopqrstuvwxyz";
const DIGITS: &str = "0123456789";
const DIGITS_CLEAR: &str = "23456789";
const SYMBOLS: &str = "!@#$%^&*()-_=+[]{}:;,.?/";

pub fn generate_password(opts: &PasswordGenOptions) -> Result<GeneratedPassword, String> {
    let length = opts.length.clamp(4, 128);
    let mut pools: Vec<Vec<char>> = Vec::new();

    if opts.uppercase {
        let chars = if opts.avoid_ambiguous { UPPER_CLEAR } else { UPPER };
        pools.push(chars.chars().collect());
    }
    if opts.lowercase {
        let chars = if opts.avoid_ambiguous { LOWER_CLEAR } else { LOWER };
        pools.push(chars.chars().collect());
    }
    if opts.digits {
        let chars = if opts.avoid_ambiguous { DIGITS_CLEAR } else { DIGITS };
        pools.push(chars.chars().collect());
    }
    if opts.symbols {
        pools.push(SYMBOLS.chars().collect());
    }

    if pools.is_empty() {
        return Err("Sélectionnez au moins un type de caractère.".into());
    }

    let combined: Vec<char> = pools.iter().flatten().copied().collect();
    let mut rng = rand::rng();
    let mut chars: Vec<char> = Vec::with_capacity(length);

    for pool in &pools {
        if chars.len() < length {
            if let Some(&ch) = pool.choose(&mut rng) {
                chars.push(ch);
            }
        }
    }

    while chars.len() < length {
        if let Some(&ch) = combined.choose(&mut rng) {
            chars.push(ch);
        }
    }

    chars.shuffle(&mut rng);
    let password: String = chars.into_iter().collect();
    let (entropy_bits, strength_score, strength_label) =
        estimate_strength(&password, combined.len());

    Ok(GeneratedPassword {
        password,
        entropy_bits,
        strength_label,
        strength_score,
    })
}

pub fn estimate_strength(password: &str, alphabet_override: usize) -> (f64, u8, String) {
    if password.is_empty() {
        return (0.0, 0, "Vide".into());
    }
    let pool_size = if alphabet_override > 0 {
        alphabet_override
    } else {
        let mut size = 0usize;
        if password.chars().any(|c| c.is_ascii_lowercase()) {
            size += 26;
        }
        if password.chars().any(|c| c.is_ascii_uppercase()) {
            size += 26;
        }
        if password.chars().any(|c| c.is_ascii_digit()) {
            size += 10;
        }
        if password.chars().any(|c| !c.is_ascii_alphanumeric()) {
            size += 24;
        }
        size.max(10)
    };

    let entropy = (password.chars().count() as f64) * (pool_size as f64).log2();
    let (score, label) = if entropy < 36.0 {
        (1, "Faible")
    } else if entropy < 60.0 {
        (2, "Moyen")
    } else if entropy < 85.0 {
        (3, "Fort")
    } else {
        (4, "Très fort")
    };

    ((entropy * 10.0).round() / 10.0, score, label.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_requested_length_and_classes() {
        let res = generate_password(&PasswordGenOptions {
            length: 20,
            uppercase: true,
            lowercase: true,
            digits: true,
            symbols: true,
            avoid_ambiguous: true,
        })
        .expect("should generate");

        assert_eq!(res.password.chars().count(), 20);
        assert!(res.password.chars().any(|c| c.is_ascii_uppercase()));
        assert!(res.password.chars().any(|c| c.is_ascii_lowercase()));
        assert!(res.password.chars().any(|c| c.is_ascii_digit()));
        assert!(!res.password.contains('0'));
        assert!(!res.password.contains('O'));
        assert!(!res.password.contains('l'));
        assert!(res.strength_score >= 3);
    }

    #[test]
    fn rejects_empty_character_sets() {
        let err = generate_password(&PasswordGenOptions {
            length: 16,
            uppercase: false,
            lowercase: false,
            digits: false,
            symbols: false,
            avoid_ambiguous: false,
        })
        .unwrap_err();
        assert!(!err.is_empty());
    }
}
