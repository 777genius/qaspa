// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'faucet_stats.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$FaucetStats {

 int get totalClaims; Amount get totalAmount; int get uniqueAddresses; int get claimsLast24h; Amount get amountLast24h; int get pendingClaims; int get failedClaims;
/// Create a copy of FaucetStats
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$FaucetStatsCopyWith<FaucetStats> get copyWith => _$FaucetStatsCopyWithImpl<FaucetStats>(this as FaucetStats, _$identity);

  /// Serializes this FaucetStats to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is FaucetStats&&(identical(other.totalClaims, totalClaims) || other.totalClaims == totalClaims)&&(identical(other.totalAmount, totalAmount) || other.totalAmount == totalAmount)&&(identical(other.uniqueAddresses, uniqueAddresses) || other.uniqueAddresses == uniqueAddresses)&&(identical(other.claimsLast24h, claimsLast24h) || other.claimsLast24h == claimsLast24h)&&(identical(other.amountLast24h, amountLast24h) || other.amountLast24h == amountLast24h)&&(identical(other.pendingClaims, pendingClaims) || other.pendingClaims == pendingClaims)&&(identical(other.failedClaims, failedClaims) || other.failedClaims == failedClaims));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,totalClaims,totalAmount,uniqueAddresses,claimsLast24h,amountLast24h,pendingClaims,failedClaims);

@override
String toString() {
  return 'FaucetStats(totalClaims: $totalClaims, totalAmount: $totalAmount, uniqueAddresses: $uniqueAddresses, claimsLast24h: $claimsLast24h, amountLast24h: $amountLast24h, pendingClaims: $pendingClaims, failedClaims: $failedClaims)';
}


}

/// @nodoc
abstract mixin class $FaucetStatsCopyWith<$Res>  {
  factory $FaucetStatsCopyWith(FaucetStats value, $Res Function(FaucetStats) _then) = _$FaucetStatsCopyWithImpl;
@useResult
$Res call({
 int totalClaims, Amount totalAmount, int uniqueAddresses, int claimsLast24h, Amount amountLast24h, int pendingClaims, int failedClaims
});




}
/// @nodoc
class _$FaucetStatsCopyWithImpl<$Res>
    implements $FaucetStatsCopyWith<$Res> {
  _$FaucetStatsCopyWithImpl(this._self, this._then);

  final FaucetStats _self;
  final $Res Function(FaucetStats) _then;

/// Create a copy of FaucetStats
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? totalClaims = null,Object? totalAmount = null,Object? uniqueAddresses = null,Object? claimsLast24h = null,Object? amountLast24h = null,Object? pendingClaims = null,Object? failedClaims = null,}) {
  return _then(_self.copyWith(
totalClaims: null == totalClaims ? _self.totalClaims : totalClaims // ignore: cast_nullable_to_non_nullable
as int,totalAmount: null == totalAmount ? _self.totalAmount : totalAmount // ignore: cast_nullable_to_non_nullable
as Amount,uniqueAddresses: null == uniqueAddresses ? _self.uniqueAddresses : uniqueAddresses // ignore: cast_nullable_to_non_nullable
as int,claimsLast24h: null == claimsLast24h ? _self.claimsLast24h : claimsLast24h // ignore: cast_nullable_to_non_nullable
as int,amountLast24h: null == amountLast24h ? _self.amountLast24h : amountLast24h // ignore: cast_nullable_to_non_nullable
as Amount,pendingClaims: null == pendingClaims ? _self.pendingClaims : pendingClaims // ignore: cast_nullable_to_non_nullable
as int,failedClaims: null == failedClaims ? _self.failedClaims : failedClaims // ignore: cast_nullable_to_non_nullable
as int,
  ));
}

}


/// Adds pattern-matching-related methods to [FaucetStats].
extension FaucetStatsPatterns on FaucetStats {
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

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _FaucetStats value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _FaucetStats() when $default != null:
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

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _FaucetStats value)  $default,){
final _that = this;
switch (_that) {
case _FaucetStats():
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

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _FaucetStats value)?  $default,){
final _that = this;
switch (_that) {
case _FaucetStats() when $default != null:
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

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( int totalClaims,  Amount totalAmount,  int uniqueAddresses,  int claimsLast24h,  Amount amountLast24h,  int pendingClaims,  int failedClaims)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _FaucetStats() when $default != null:
return $default(_that.totalClaims,_that.totalAmount,_that.uniqueAddresses,_that.claimsLast24h,_that.amountLast24h,_that.pendingClaims,_that.failedClaims);case _:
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

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( int totalClaims,  Amount totalAmount,  int uniqueAddresses,  int claimsLast24h,  Amount amountLast24h,  int pendingClaims,  int failedClaims)  $default,) {final _that = this;
switch (_that) {
case _FaucetStats():
return $default(_that.totalClaims,_that.totalAmount,_that.uniqueAddresses,_that.claimsLast24h,_that.amountLast24h,_that.pendingClaims,_that.failedClaims);}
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

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( int totalClaims,  Amount totalAmount,  int uniqueAddresses,  int claimsLast24h,  Amount amountLast24h,  int pendingClaims,  int failedClaims)?  $default,) {final _that = this;
switch (_that) {
case _FaucetStats() when $default != null:
return $default(_that.totalClaims,_that.totalAmount,_that.uniqueAddresses,_that.claimsLast24h,_that.amountLast24h,_that.pendingClaims,_that.failedClaims);case _:
  return null;

}
}

}

/// @nodoc

@JsonSerializable(converters: [AmountConverter()])
class _FaucetStats extends FaucetStats {
  const _FaucetStats({required this.totalClaims, required this.totalAmount, required this.uniqueAddresses, required this.claimsLast24h, required this.amountLast24h, required this.pendingClaims, required this.failedClaims}): super._();
  factory _FaucetStats.fromJson(Map<String, dynamic> json) => _$FaucetStatsFromJson(json);

@override final  int totalClaims;
@override final  Amount totalAmount;
@override final  int uniqueAddresses;
@override final  int claimsLast24h;
@override final  Amount amountLast24h;
@override final  int pendingClaims;
@override final  int failedClaims;

/// Create a copy of FaucetStats
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$FaucetStatsCopyWith<_FaucetStats> get copyWith => __$FaucetStatsCopyWithImpl<_FaucetStats>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$FaucetStatsToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _FaucetStats&&(identical(other.totalClaims, totalClaims) || other.totalClaims == totalClaims)&&(identical(other.totalAmount, totalAmount) || other.totalAmount == totalAmount)&&(identical(other.uniqueAddresses, uniqueAddresses) || other.uniqueAddresses == uniqueAddresses)&&(identical(other.claimsLast24h, claimsLast24h) || other.claimsLast24h == claimsLast24h)&&(identical(other.amountLast24h, amountLast24h) || other.amountLast24h == amountLast24h)&&(identical(other.pendingClaims, pendingClaims) || other.pendingClaims == pendingClaims)&&(identical(other.failedClaims, failedClaims) || other.failedClaims == failedClaims));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,totalClaims,totalAmount,uniqueAddresses,claimsLast24h,amountLast24h,pendingClaims,failedClaims);

@override
String toString() {
  return 'FaucetStats(totalClaims: $totalClaims, totalAmount: $totalAmount, uniqueAddresses: $uniqueAddresses, claimsLast24h: $claimsLast24h, amountLast24h: $amountLast24h, pendingClaims: $pendingClaims, failedClaims: $failedClaims)';
}


}

/// @nodoc
abstract mixin class _$FaucetStatsCopyWith<$Res> implements $FaucetStatsCopyWith<$Res> {
  factory _$FaucetStatsCopyWith(_FaucetStats value, $Res Function(_FaucetStats) _then) = __$FaucetStatsCopyWithImpl;
@override @useResult
$Res call({
 int totalClaims, Amount totalAmount, int uniqueAddresses, int claimsLast24h, Amount amountLast24h, int pendingClaims, int failedClaims
});




}
/// @nodoc
class __$FaucetStatsCopyWithImpl<$Res>
    implements _$FaucetStatsCopyWith<$Res> {
  __$FaucetStatsCopyWithImpl(this._self, this._then);

  final _FaucetStats _self;
  final $Res Function(_FaucetStats) _then;

/// Create a copy of FaucetStats
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? totalClaims = null,Object? totalAmount = null,Object? uniqueAddresses = null,Object? claimsLast24h = null,Object? amountLast24h = null,Object? pendingClaims = null,Object? failedClaims = null,}) {
  return _then(_FaucetStats(
totalClaims: null == totalClaims ? _self.totalClaims : totalClaims // ignore: cast_nullable_to_non_nullable
as int,totalAmount: null == totalAmount ? _self.totalAmount : totalAmount // ignore: cast_nullable_to_non_nullable
as Amount,uniqueAddresses: null == uniqueAddresses ? _self.uniqueAddresses : uniqueAddresses // ignore: cast_nullable_to_non_nullable
as int,claimsLast24h: null == claimsLast24h ? _self.claimsLast24h : claimsLast24h // ignore: cast_nullable_to_non_nullable
as int,amountLast24h: null == amountLast24h ? _self.amountLast24h : amountLast24h // ignore: cast_nullable_to_non_nullable
as Amount,pendingClaims: null == pendingClaims ? _self.pendingClaims : pendingClaims // ignore: cast_nullable_to_non_nullable
as int,failedClaims: null == failedClaims ? _self.failedClaims : failedClaims // ignore: cast_nullable_to_non_nullable
as int,
  ));
}


}

// dart format on
