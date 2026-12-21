use anchor_lang::prelude::*;

#[error_code]
pub enum MenkoError {
    #[msg("Pack needs 1 to 12 items, each with a weight and an amount")]
    BadPack,
    #[msg("Unknown asset")]
    UnknownAsset,
    #[msg("Battle needs 2 to 4 seats and 1 to 5 rounds")]
    BadBattleConfig,
    #[msg("2v2 needs exactly 4 seats")]
    BadTeams,
    #[msg("That seat is taken or does not exist")]
    SeatTaken,
    #[msg("You already have a seat in this battle")]
    AlreadySeated,
    #[msg("Only the creator can do this")]
    NotCreator,
    #[msg("The battle is not in the right stage for this")]
    WrongStage,
    #[msg("Too early for that")]
    TooEarly,
    #[msg("A draw is already in flight")]
    DrawInFlight,
    #[msg("This draw result is not the one we asked for")]
    UnexpectedDraw,
    #[msg("Wrong price feed account")]
    WrongPriceFeed,
    #[msg("Price feed data is not usable")]
    BadPriceData,
    #[msg("Price is too old")]
    StalePrice,
    #[msg("A price feed for one of the pack's assets is missing")]
    MissingPriceFeed,
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Seat owner accounts are missing or out of order")]
    BadSeatAccounts,
    #[msg("Only the seat's player can slam, once, on a card they hold")]
    BadSlam,
    #[msg("Battles can only be delegated to a MagicBlock validator")]
    UnknownValidator,
    #[msg("Battle cannot be cancelled yet")]
    CannotCancel,
    #[msg("Only the player in this seat can do that")]
    NotSeatOwner,
    #[msg("This battle keeps slams sealed until the bell: the sealed box is missing or wrong")]
    BadSealedBox,
    #[msg("The sealed box is not locked yet")]
    BoxNotLocked,
}
