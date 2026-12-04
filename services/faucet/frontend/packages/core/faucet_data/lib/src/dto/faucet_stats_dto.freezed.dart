// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'faucet_stats_dto.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$FaucetStatsDto {

@JsonKey(name: 'total_claims') int get totalClaims;@JsonKey(name: 'total_amount_kas') String get totalAmountKas;@JsonKey(name: 'unique_addresses') int get uniqueAddresses;@JsonKey(name: 'claims_last_24h') int get claimsLast24h;@JsonKey(name: 'amount_last_24h_kas') String get amountLast24hKas;@JsonKey(name: 'pending_claims') int get pendingClaims;@JsonKey(name: 'failed_claims') int get failedClaims;
/// Create a copy of FaucetStatsDto
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$FaucetStatsDtoCopyWith<FaucetStatsDto> get copyWith => _$FaucetStatsDtoCopyWithImpl<FaucetStatsDto>(this as FaucetStatsDto, _$identity);

  /// Serializes this FaucetStatsDto to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is FaucetStatsDto&&(identical(other.totalClaims, totalClaims) || other.totalClaims == totalClaims)&&(identical(other.totalAmountKas, totalAmountKas) || other.totalAmountKas == totalAmountKas)&&(identical(other.uniqueAddresses, uniqueAddresses) || other.uniqueAddresses == uniqueAddresses)&&(identical(other.claimsLast24h, claimsLast24h) || other.claimsLast24h == claimsLast24h)&&(identical(other.amountLast24hKas, amountLast24hKas) || other.amountLast24hKas == amountLast24hKas)&&(identical(other.pendingClaims, pendingClaims) || other.pendingClaims == pendingClaims)&&(identical(other.failedClaims, failedClaims) || other.failedClaims == failedClaims));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,totalClaims,totalAmountKas,uniqueAddresses,claimsLast24h,amountLast24hKas,pendingClaims,failedClaims);

@override
String toString() {
  return 'FaucetStatsDto(totalClaims: $totalClaims, totalAmountKas: $totalAmountKas, uniqueAddresses: $uniqueAddresses, claimsLast24h: $claimsLast24h, amountLast24hKas: $amountLast24hKas, pendingClaims: $pendingClaims, failedClaims: $failedClaims)';
}


}

/// @nodoc
abstract mixin class $FaucetStatsDtoCopyWith<$Res>  {
  factory $FaucetStatsDtoCopyWith(FaucetStatsDto value, $Res Function(FaucetStatsDto) _then) = _$FaucetStatsDtoCopyWithImpl;
@useResult
$Res call({
@JsonKey(name: 'total_claims') int totalClaims,@JsonKey(name: 'total_amount_kas') String totalAmountKas,@JsonKey(name: 'unique_addresses') int uniqueAddresses,@JsonKey(name: 'claims_last_24h') int claimsLast24h,@JsonKey(name: 'amount_last_24h_kas') String amountLast24hKas,@JsonKey(name: 'pending_claims') int pendingClaims,@JsonKey(name: 'failed_claims') int failedClaims
});




}
/// @nodoc
class _$FaucetStatsDtoCopyWithImpl<$Res>
    implements $FaucetStatsDtoCopyWith<$Res> {
  _$FaucetStatsDtoCopyWithImpl(this._self, this._then);

  final FaucetStatsDto _self;
  final $Res Function(FaucetStatsDto) _then;

/// Create a copy of FaucetStatsDto
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? totalClaims = null,Object? totalAmountKas = null,Object? uniqueAddresses = null,Object? claimsLast24h = null,Object? amountLast24hKas = null,Object? pendingClaims = null,Object? failedClaims = null,}) {
  return _then(_self.copyWith(
totalClaims: null == totalClaims ? _self.totalClaims : totalClaims // ignore: cast_nullable_to_non_nullable
as int,totalAmountKas: null == totalAmountKas ? _self.totalAmountKas : totalAmountKas // ignore: cast_nullable_to_non_nullable
as String,uniqueAddresses: null == uniqueAddresses ? _self.uniqueAddresses : uniqueAddresses // ignore: cast_nullable_to_non_nullable
as int,claimsLast24h: null == claimsLast24h ? _self.claimsLast24h : claimsLast24h // ignore: cast_nullable_to_non_nullable
as int,amountLast24hKas: null == amountLast24hKas ? _self.amountLast24hKas : amountLast24hKas // ignore: cast_nullable_to_non_nullable
as String,pendingClaims: null == pendingClaims ? _self.pendingClaims : pendingClaims // ignore: cast_nullable_to_non_nullable
as int,failedClaims: null == failedClaims ? _self.failedClaims : failedClaims // ignore: cast_nullable_to_non_nullable
as int,
  ));
}

}


/// Adds pattern-matching-related methods to [FaucetStatsDto].
extension FaucetStatsDtoPatterns on FaucetStatsDto {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _FaucetStatsDto value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _FaucetStatsDto() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _FaucetStatsDto value)  $default,){
final _that = this;
switch (_that) {
case _FaucetStatsDto():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _FaucetStatsDto value)?  $default,){
final _that = this;
switch (_that) {
case _FaucetStatsDto() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function(@JsonKey(name: 'total_claims')  int totalClaims, @JsonKey(name: 'total_amount_kas')  String totalAmountKas, @JsonKey(name: 'unique_addresses')  int uniqueAddresses, @JsonKey(name: 'claims_last_24h')  int claimsLast24h, @JsonKey(name: 'amount_last_24h_kas')  String amountLast24hKas, @JsonKey(name: 'pending_claims')  int pendingClaims, @JsonKey(name: 'failed_claims')  int failedClaims)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _FaucetStatsDto() when $default != null:
return $default(_that.totalClaims,_that.totalAmountKas,_that.uniqueAddresses,_that.claimsLast24h,_that.amountLast24hKas,_that.pendingClaims,_that.failedClaims);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function(@JsonKey(name: 'total_claims')  int totalClaims, @JsonKey(name: 'total_amount_kas')  String totalAmountKas, @JsonKey(name: 'unique_addresses')  int uniqueAddresses, @JsonKey(name: 'claims_last_24h')  int claimsLast24h, @JsonKey(name: 'amount_last_24h_kas')  String amountLast24hKas, @JsonKey(name: 'pending_claims')  int pendingClaims, @JsonKey(name: 'failed_claims')  int failedClaims)  $default,) {final _that = this;
switch (_that) {
case _FaucetStatsDto():
return $default(_that.totalClaims,_that.totalAmountKas,_that.uniqueAddresses,_that.claimsLast24h,_that.amountLast24hKas,_that.pendingClaims,_that.failedClaims);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function(@JsonKey(name: 'total_claims')  int totalClaims, @JsonKey(name: 'total_amount_kas')  String totalAmountKas, @JsonKey(name: 'unique_addresses')  int uniqueAddresses, @JsonKey(name: 'claims_last_24h')  int claimsLast24h, @JsonKey(name: 'amount_last_24h_kas')  String amountLast24hKas, @JsonKey(name: 'pending_claims')  int pendingClaims, @JsonKey(name: 'failed_claims')  int failedClaims)?  $default,) {final _that = this;
switch (_that) {
case _FaucetStatsDto() when $default != null:
return $default(_that.totalClaims,_that.totalAmountKas,_that.uniqueAddresses,_that.claimsLast24h,_that.amountLast24hKas,_that.pendingClaims,_that.failedClaims);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _FaucetStatsDto implements FaucetStatsDto {
  const _FaucetStatsDto({@JsonKey(name: 'total_claims') required this.totalClaims, @JsonKey(name: 'total_amount_kas') required this.totalAmountKas, @JsonKey(name: 'unique_addresses') required this.uniqueAddresses, @JsonKey(name: 'claims_last_24h') required this.claimsLast24h, @JsonKey(name: 'amount_last_24h_kas') required this.amountLast24hKas, @JsonKey(name: 'pending_claims') required this.pendingClaims, @JsonKey(name: 'failed_claims') required this.failedClaims});
  factory _FaucetStatsDto.fromJson(Map<String, dynamic> json) => _$FaucetStatsDtoFromJson(json);

@override@JsonKey(name: 'total_claims') final  int totalClaims;
@override@JsonKey(name: 'total_amount_kas') final  String totalAmountKas;
@override@JsonKey(name: 'unique_addresses') final  int uniqueAddresses;
@override@JsonKey(name: 'claims_last_24h') final  int claimsLast24h;
@override@JsonKey(name: 'amount_last_24h_kas') final  String amountLast24hKas;
@override@JsonKey(name: 'pending_claims') final  int pendingClaims;
@override@JsonKey(name: 'failed_claims') final  int failedClaims;

/// Create a copy of FaucetStatsDto
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$FaucetStatsDtoCopyWith<_FaucetStatsDto> get copyWith => __$FaucetStatsDtoCopyWithImpl<_FaucetStatsDto>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$FaucetStatsDtoToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _FaucetStatsDto&&(identical(other.totalClaims, totalClaims) || other.totalClaims == totalClaims)&&(identical(other.totalAmountKas, totalAmountKas) || other.totalAmountKas == totalAmountKas)&&(identical(other.uniqueAddresses, uniqueAddresses) || other.uniqueAddresses == uniqueAddresses)&&(identical(other.claimsLast24h, claimsLast24h) || other.claimsLast24h == claimsLast24h)&&(identical(other.amountLast24hKas, amountLast24hKas) || other.amountLast24hKas == amountLast24hKas)&&(identical(other.pendingClaims, pendingClaims) || other.pendingClaims == pendingClaims)&&(identical(other.failedClaims, failedClaims) || other.failedClaims == failedClaims));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,totalClaims,totalAmountKas,uniqueAddresses,claimsLast24h,amountLast24hKas,pendingClaims,failedClaims);

@override
String toString() {
  return 'FaucetStatsDto(totalClaims: $totalClaims, totalAmountKas: $totalAmountKas, uniqueAddresses: $uniqueAddresses, claimsLast24h: $claimsLast24h, amountLast24hKas: $amountLast24hKas, pendingClaims: $pendingClaims, failedClaims: $failedClaims)';
}


}

/// @nodoc
abstract mixin class _$FaucetStatsDtoCopyWith<$Res> implements $FaucetStatsDtoCopyWith<$Res> {
  factory _$FaucetStatsDtoCopyWith(_FaucetStatsDto value, $Res Function(_FaucetStatsDto) _then) = __$FaucetStatsDtoCopyWithImpl;
@override @useResult
$Res call({
@JsonKey(name: 'total_claims') int totalClaims,@JsonKey(name: 'total_amount_kas') String totalAmountKas,@JsonKey(name: 'unique_addresses') int uniqueAddresses,@JsonKey(name: 'claims_last_24h') int claimsLast24h,@JsonKey(name: 'amount_last_24h_kas') String amountLast24hKas,@JsonKey(name: 'pending_claims') int pendingClaims,@JsonKey(name: 'failed_claims') int failedClaims
});




}
/// @nodoc
class __$FaucetStatsDtoCopyWithImpl<$Res>
    implements _$FaucetStatsDtoCopyWith<$Res> {
  __$FaucetStatsDtoCopyWithImpl(this._self, this._then);

  final _FaucetStatsDto _self;
  final $Res Function(_FaucetStatsDto) _then;

/// Create a copy of FaucetStatsDto
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? totalClaims = null,Object? totalAmountKas = null,Object? uniqueAddresses = null,Object? claimsLast24h = null,Object? amountLast24hKas = null,Object? pendingClaims = null,Object? failedClaims = null,}) {
  return _then(_FaucetStatsDto(
totalClaims: null == totalClaims ? _self.totalClaims : totalClaims // ignore: cast_nullable_to_non_nullable
as int,totalAmountKas: null == totalAmountKas ? _self.totalAmountKas : totalAmountKas // ignore: cast_nullable_to_non_nullable
as String,uniqueAddresses: null == uniqueAddresses ? _self.uniqueAddresses : uniqueAddresses // ignore: cast_nullable_to_non_nullable
as int,claimsLast24h: null == claimsLast24h ? _self.claimsLast24h : claimsLast24h // ignore: cast_nullable_to_non_nullable
as int,amountLast24hKas: null == amountLast24hKas ? _self.amountLast24hKas : amountLast24hKas // ignore: cast_nullable_to_non_nullable
as String,pendingClaims: null == pendingClaims ? _self.pendingClaims : pendingClaims // ignore: cast_nullable_to_non_nullable
as int,failedClaims: null == failedClaims ? _self.failedClaims : failedClaims // ignore: cast_nullable_to_non_nullable
as int,
  ));
}


}

// dart format on
