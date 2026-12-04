// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'network_status_dto.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$NetworkStatusDto {

 String get network; bool get enabled; int get balance;@JsonKey(name: 'balance_formatted') String get balanceFormatted;@JsonKey(name: 'payout_amount') int get payoutAmount;@JsonKey(name: 'payout_amount_formatted') String get payoutAmountFormatted;@JsonKey(name: 'is_synced') bool get isSynced;@JsonKey(name: 'is_operational') bool get isOperational;
/// Create a copy of NetworkStatusDto
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$NetworkStatusDtoCopyWith<NetworkStatusDto> get copyWith => _$NetworkStatusDtoCopyWithImpl<NetworkStatusDto>(this as NetworkStatusDto, _$identity);

  /// Serializes this NetworkStatusDto to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is NetworkStatusDto&&(identical(other.network, network) || other.network == network)&&(identical(other.enabled, enabled) || other.enabled == enabled)&&(identical(other.balance, balance) || other.balance == balance)&&(identical(other.balanceFormatted, balanceFormatted) || other.balanceFormatted == balanceFormatted)&&(identical(other.payoutAmount, payoutAmount) || other.payoutAmount == payoutAmount)&&(identical(other.payoutAmountFormatted, payoutAmountFormatted) || other.payoutAmountFormatted == payoutAmountFormatted)&&(identical(other.isSynced, isSynced) || other.isSynced == isSynced)&&(identical(other.isOperational, isOperational) || other.isOperational == isOperational));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,network,enabled,balance,balanceFormatted,payoutAmount,payoutAmountFormatted,isSynced,isOperational);

@override
String toString() {
  return 'NetworkStatusDto(network: $network, enabled: $enabled, balance: $balance, balanceFormatted: $balanceFormatted, payoutAmount: $payoutAmount, payoutAmountFormatted: $payoutAmountFormatted, isSynced: $isSynced, isOperational: $isOperational)';
}


}

/// @nodoc
abstract mixin class $NetworkStatusDtoCopyWith<$Res>  {
  factory $NetworkStatusDtoCopyWith(NetworkStatusDto value, $Res Function(NetworkStatusDto) _then) = _$NetworkStatusDtoCopyWithImpl;
@useResult
$Res call({
 String network, bool enabled, int balance,@JsonKey(name: 'balance_formatted') String balanceFormatted,@JsonKey(name: 'payout_amount') int payoutAmount,@JsonKey(name: 'payout_amount_formatted') String payoutAmountFormatted,@JsonKey(name: 'is_synced') bool isSynced,@JsonKey(name: 'is_operational') bool isOperational
});




}
/// @nodoc
class _$NetworkStatusDtoCopyWithImpl<$Res>
    implements $NetworkStatusDtoCopyWith<$Res> {
  _$NetworkStatusDtoCopyWithImpl(this._self, this._then);

  final NetworkStatusDto _self;
  final $Res Function(NetworkStatusDto) _then;

/// Create a copy of NetworkStatusDto
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? network = null,Object? enabled = null,Object? balance = null,Object? balanceFormatted = null,Object? payoutAmount = null,Object? payoutAmountFormatted = null,Object? isSynced = null,Object? isOperational = null,}) {
  return _then(_self.copyWith(
network: null == network ? _self.network : network // ignore: cast_nullable_to_non_nullable
as String,enabled: null == enabled ? _self.enabled : enabled // ignore: cast_nullable_to_non_nullable
as bool,balance: null == balance ? _self.balance : balance // ignore: cast_nullable_to_non_nullable
as int,balanceFormatted: null == balanceFormatted ? _self.balanceFormatted : balanceFormatted // ignore: cast_nullable_to_non_nullable
as String,payoutAmount: null == payoutAmount ? _self.payoutAmount : payoutAmount // ignore: cast_nullable_to_non_nullable
as int,payoutAmountFormatted: null == payoutAmountFormatted ? _self.payoutAmountFormatted : payoutAmountFormatted // ignore: cast_nullable_to_non_nullable
as String,isSynced: null == isSynced ? _self.isSynced : isSynced // ignore: cast_nullable_to_non_nullable
as bool,isOperational: null == isOperational ? _self.isOperational : isOperational // ignore: cast_nullable_to_non_nullable
as bool,
  ));
}

}


/// Adds pattern-matching-related methods to [NetworkStatusDto].
extension NetworkStatusDtoPatterns on NetworkStatusDto {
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

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _NetworkStatusDto value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _NetworkStatusDto() when $default != null:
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

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _NetworkStatusDto value)  $default,){
final _that = this;
switch (_that) {
case _NetworkStatusDto():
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

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _NetworkStatusDto value)?  $default,){
final _that = this;
switch (_that) {
case _NetworkStatusDto() when $default != null:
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

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( String network,  bool enabled,  int balance, @JsonKey(name: 'balance_formatted')  String balanceFormatted, @JsonKey(name: 'payout_amount')  int payoutAmount, @JsonKey(name: 'payout_amount_formatted')  String payoutAmountFormatted, @JsonKey(name: 'is_synced')  bool isSynced, @JsonKey(name: 'is_operational')  bool isOperational)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _NetworkStatusDto() when $default != null:
return $default(_that.network,_that.enabled,_that.balance,_that.balanceFormatted,_that.payoutAmount,_that.payoutAmountFormatted,_that.isSynced,_that.isOperational);case _:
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

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( String network,  bool enabled,  int balance, @JsonKey(name: 'balance_formatted')  String balanceFormatted, @JsonKey(name: 'payout_amount')  int payoutAmount, @JsonKey(name: 'payout_amount_formatted')  String payoutAmountFormatted, @JsonKey(name: 'is_synced')  bool isSynced, @JsonKey(name: 'is_operational')  bool isOperational)  $default,) {final _that = this;
switch (_that) {
case _NetworkStatusDto():
return $default(_that.network,_that.enabled,_that.balance,_that.balanceFormatted,_that.payoutAmount,_that.payoutAmountFormatted,_that.isSynced,_that.isOperational);}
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

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( String network,  bool enabled,  int balance, @JsonKey(name: 'balance_formatted')  String balanceFormatted, @JsonKey(name: 'payout_amount')  int payoutAmount, @JsonKey(name: 'payout_amount_formatted')  String payoutAmountFormatted, @JsonKey(name: 'is_synced')  bool isSynced, @JsonKey(name: 'is_operational')  bool isOperational)?  $default,) {final _that = this;
switch (_that) {
case _NetworkStatusDto() when $default != null:
return $default(_that.network,_that.enabled,_that.balance,_that.balanceFormatted,_that.payoutAmount,_that.payoutAmountFormatted,_that.isSynced,_that.isOperational);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _NetworkStatusDto implements NetworkStatusDto {
  const _NetworkStatusDto({required this.network, required this.enabled, required this.balance, @JsonKey(name: 'balance_formatted') required this.balanceFormatted, @JsonKey(name: 'payout_amount') required this.payoutAmount, @JsonKey(name: 'payout_amount_formatted') required this.payoutAmountFormatted, @JsonKey(name: 'is_synced') required this.isSynced, @JsonKey(name: 'is_operational') required this.isOperational});
  factory _NetworkStatusDto.fromJson(Map<String, dynamic> json) => _$NetworkStatusDtoFromJson(json);

@override final  String network;
@override final  bool enabled;
@override final  int balance;
@override@JsonKey(name: 'balance_formatted') final  String balanceFormatted;
@override@JsonKey(name: 'payout_amount') final  int payoutAmount;
@override@JsonKey(name: 'payout_amount_formatted') final  String payoutAmountFormatted;
@override@JsonKey(name: 'is_synced') final  bool isSynced;
@override@JsonKey(name: 'is_operational') final  bool isOperational;

/// Create a copy of NetworkStatusDto
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$NetworkStatusDtoCopyWith<_NetworkStatusDto> get copyWith => __$NetworkStatusDtoCopyWithImpl<_NetworkStatusDto>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$NetworkStatusDtoToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _NetworkStatusDto&&(identical(other.network, network) || other.network == network)&&(identical(other.enabled, enabled) || other.enabled == enabled)&&(identical(other.balance, balance) || other.balance == balance)&&(identical(other.balanceFormatted, balanceFormatted) || other.balanceFormatted == balanceFormatted)&&(identical(other.payoutAmount, payoutAmount) || other.payoutAmount == payoutAmount)&&(identical(other.payoutAmountFormatted, payoutAmountFormatted) || other.payoutAmountFormatted == payoutAmountFormatted)&&(identical(other.isSynced, isSynced) || other.isSynced == isSynced)&&(identical(other.isOperational, isOperational) || other.isOperational == isOperational));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,network,enabled,balance,balanceFormatted,payoutAmount,payoutAmountFormatted,isSynced,isOperational);

@override
String toString() {
  return 'NetworkStatusDto(network: $network, enabled: $enabled, balance: $balance, balanceFormatted: $balanceFormatted, payoutAmount: $payoutAmount, payoutAmountFormatted: $payoutAmountFormatted, isSynced: $isSynced, isOperational: $isOperational)';
}


}

/// @nodoc
abstract mixin class _$NetworkStatusDtoCopyWith<$Res> implements $NetworkStatusDtoCopyWith<$Res> {
  factory _$NetworkStatusDtoCopyWith(_NetworkStatusDto value, $Res Function(_NetworkStatusDto) _then) = __$NetworkStatusDtoCopyWithImpl;
@override @useResult
$Res call({
 String network, bool enabled, int balance,@JsonKey(name: 'balance_formatted') String balanceFormatted,@JsonKey(name: 'payout_amount') int payoutAmount,@JsonKey(name: 'payout_amount_formatted') String payoutAmountFormatted,@JsonKey(name: 'is_synced') bool isSynced,@JsonKey(name: 'is_operational') bool isOperational
});




}
/// @nodoc
class __$NetworkStatusDtoCopyWithImpl<$Res>
    implements _$NetworkStatusDtoCopyWith<$Res> {
  __$NetworkStatusDtoCopyWithImpl(this._self, this._then);

  final _NetworkStatusDto _self;
  final $Res Function(_NetworkStatusDto) _then;

/// Create a copy of NetworkStatusDto
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? network = null,Object? enabled = null,Object? balance = null,Object? balanceFormatted = null,Object? payoutAmount = null,Object? payoutAmountFormatted = null,Object? isSynced = null,Object? isOperational = null,}) {
  return _then(_NetworkStatusDto(
network: null == network ? _self.network : network // ignore: cast_nullable_to_non_nullable
as String,enabled: null == enabled ? _self.enabled : enabled // ignore: cast_nullable_to_non_nullable
as bool,balance: null == balance ? _self.balance : balance // ignore: cast_nullable_to_non_nullable
as int,balanceFormatted: null == balanceFormatted ? _self.balanceFormatted : balanceFormatted // ignore: cast_nullable_to_non_nullable
as String,payoutAmount: null == payoutAmount ? _self.payoutAmount : payoutAmount // ignore: cast_nullable_to_non_nullable
as int,payoutAmountFormatted: null == payoutAmountFormatted ? _self.payoutAmountFormatted : payoutAmountFormatted // ignore: cast_nullable_to_non_nullable
as String,isSynced: null == isSynced ? _self.isSynced : isSynced // ignore: cast_nullable_to_non_nullable
as bool,isOperational: null == isOperational ? _self.isOperational : isOperational // ignore: cast_nullable_to_non_nullable
as bool,
  ));
}


}

// dart format on
